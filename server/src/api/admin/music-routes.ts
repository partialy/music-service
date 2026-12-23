import { randomUUID } from 'node:crypto';
import express from 'express';
import { z } from 'zod';
import type { AppConfig } from '../../config/env';
import type { ServiceId, UpstreamServiceDef } from '../../config/services';
import type { MemoryLruCache } from '../../gateway/cache/memory-lru';
import { testHttpServiceCredential } from '../../gateway/http-forwarder';
import type { ServiceGuardRegistry } from '../../gateway/resilience/circuit-breaker';
import type { ServiceHealthMonitor } from '../../gateway/resilience/health-monitor';
import type { MusicEngineClient } from '../../modules/music/engine-client';
import { isPlatform } from '../../modules/music/platforms';
import { createQqUserLoginRouter } from '../../modules/music/qq-user-login';
import type { CredentialStore } from '../../modules/platform-credentials/store';
import { GatewayMetricsService, logCleanupSchema, metricsFilterSchema } from '../../observability/metrics';
import { ApiError, ok, respond } from '../types';
import { parseInput } from '../validation';

export interface MusicAdminDeps {
  config: AppConfig;
  services: readonly UpstreamServiceDef[];
  credentials: CredentialStore;
  engine: MusicEngineClient;
  healthMonitor: ServiceHealthMonitor;
  guards: ServiceGuardRegistry;
  cache: MemoryLruCache;
  metrics: GatewayMetricsService;
}

const purgeCacheSchema = z.strictObject({
  service: z.enum(['kg', 'kg-lite', 'wy', 'qq', 'lib']).optional(),
  pathPrefix: z.string().trim().min(1).max(200).optional(),
}).optional();

export function createMusicAdminRoutes(deps: MusicAdminDeps) {
  const router = express.Router();
  const { config, services, credentials, engine, healthMonitor, guards, cache, metrics } = deps;

  // 个人 QQ 登录中继（前置网关统一认证）
  router.use('/music/user-login/qq', createQqUserLoginRouter(engine));

  // 嵌入配置下发（供前端 IframeEmbedGuard 校验）
  router.get('/embed-config', (_req, res) => {
    res.json(ok({
      allowOrigins: config.adminEmbedAllowOrigins,
      allowDirect: config.adminEmbedAllowDirect,
    }));
  });

  // 凭据管理
  router.get('/credentials', (_req, res) => respond(res, 200, 'success', 'OK', credentials.list()));
  router.put('/credentials/:platform', (req, res) => {
    const { platform, adapter } = credentialTarget(req.params.platform, req.query.adapter);
    const parsed = z.object({ cookie: z.string() }).safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, 'input', 'Cookie 必须为字符串');
    credentials.save(platform, adapter, parsed.data.cookie);
    respond(res, 200, 'success', 'OK', null);
  });
  router.delete('/credentials/:platform', (req, res) => {
    const { platform, adapter } = credentialTarget(req.params.platform, req.query.adapter);
    credentials.disable(platform, adapter);
    respond(res, 200, 'success', 'OK', null);
  });
  router.post('/credentials/:platform/test', async (req, res) => {
    const { platform, adapter } = credentialTarget(req.params.platform, req.query.adapter);
    if (adapter === 'wy' || adapter === 'kg' || adapter === 'kg-lite' || adapter === 'qq') {
      const svc = services.find((s) => s.id === adapter);
      if (!svc) throw new ApiError(503, 'server', `${adapter.toUpperCase()} engine unavailable`);
      const credential = credentials.readRaw(platform, adapter, true);
      await testHttpServiceCredential(svc, credential, config.musicGoMaxResponseBytes);
      return respond(res, 200, 'success', 'Upstream reachable', null);
    }
    const credential = credentials.readRaw(platform, adapter || 'lib');
    await engine.invoke(platform, 'song.search', { keyword: 'music' }, credential);
    respond(res, 200, 'success', 'Upstream reachable', null);
  });

  // 统一子服务健康状态 + 兼容旧单引擎查询路径
  router.get('/services/status', async (req, res) => {
    const force = req.query.refresh === '1' || req.query.refresh === 'true';
    const list = await healthMonitor.listStatuses(force);
    respond(res, 200, 'success', 'OK', list);
  });
  router.post('/services/:id/circuit/reset', (req, res) => {
    const id = req.params.id as ServiceId;
    if (!services.some((s) => s.id === id)) throw ApiError.notFound('未知子服务');
    guards.reset(id);
    respond(res, 200, 'success', '熔断状态已重置', guards.snapshot(id) ?? null);
  });
  router.get('/music/engine/qq', async (_req, res) => {
    const status = await healthMonitor.getStatus('qq');
    respond(res, 200, 'success', 'OK', {
      available: status?.available ?? false,
      version: status?.version ?? '0.9.0',
      upstream: status?.upstream ?? '',
    });
  });
  router.get('/music/engine/wy', async (_req, res) => {
    const status = await healthMonitor.getStatus('wy');
    respond(res, 200, 'success', 'OK', {
      available: status?.available ?? false,
      version: status?.version ?? '4.34.1',
      upstream: status?.upstream ?? '',
    });
  });
  router.get('/music/engine/kg-lite', async (_req, res) => {
    const status = await healthMonitor.getStatus('kg-lite');
    respond(res, 200, 'success', 'OK', {
      available: status?.available ?? false,
      version: status?.version ?? '1.6.3',
      upstream: status?.upstream ?? '',
      platform: 'lite',
    });
  });
  router.get('/music/engine/kg', async (_req, res) => {
    const status = await healthMonitor.getStatus('kg');
    respond(res, 200, 'success', 'OK', {
      available: status?.available ?? false,
      version: status?.version ?? '1.6.3',
      upstream: status?.upstream ?? '',
    });
  });
  router.get('/music/engine', async (_req, res) => {
    const status = await healthMonitor.getStatus('lib');
    respond(res, 200, 'success', 'OK', {
      available: status?.available ?? false,
      ...(status?.details ?? {}),
    });
  });

  // 缓存监控与手动清理
  router.get('/cache/stats', (_req, res) => {
    respond(res, 200, 'success', 'OK', cache.stats());
  });
  router.post('/cache/purge', (req, res) => {
    const filter = parseInput(purgeCacheSchema, req.body && Object.keys(req.body).length ? req.body : undefined);
    const removed = cache.purge(filter);
    respond(res, 200, 'success', `已清理 ${removed} 条缓存`, { removed, stats: cache.stats() });
  });

  // Go 引擎扫码登录（管理面板获取托管 Cookie，前置网关认证）
  const sessions = new Map<string, { platform: string; key: string; loginType: string; expires: number; checking?: boolean }>();
  router.post('/music/login/create', async (req, res) => {
    const { platform } = credentialTarget(req.body?.platform, 'lib');
    const loginType = req.body?.loginType ?? '';
    if (typeof loginType !== 'string' || !['', 'qq', 'wx'].includes(loginType)) {
      throw new ApiError(400, 'input', 'Invalid login type');
    }
    for (const [id, session] of sessions) if (session.expires <= Date.now()) sessions.delete(id);
    if (sessions.size >= 64) throw new ApiError(503, 'server', 'Too many login sessions');
    const data = JSON.parse(await engine.invoke(platform, 'login.create', { loginType }));
    if (typeof data?.key !== 'string' || !data.key) throw new ApiError(502, 'upstream', 'Invalid login session');
    const id = randomUUID();
    sessions.set(id, { platform, key: data.key, loginType, expires: Date.now() + 5 * 60_000 });
    const { key: _key, extra: _extra, ...safe } = data;
    respond(res, 200, 'success', 'OK', { ...safe, sessionId: id });
  });
  router.post('/music/login/check', async (req, res) => {
    const id = req.body?.sessionId;
    const session = typeof id === 'string' ? sessions.get(id) : undefined;
    if (!session || session.expires <= Date.now()) throw new ApiError(400, 'input', 'Login session expired');
    if (session.checking) throw new ApiError(409, 'input', 'Login check already in progress');
    session.checking = true;
    let data: { source?: string; status?: string; cookie?: string; cookies?: Record<string, unknown> };
    try {
      data = JSON.parse(await engine.invoke(session.platform, 'login.check', { loginType: session.loginType, key: session.key }));
    } finally {
      session.checking = false;
    }
    if (data?.status === 'success') {
      const cookie = typeof data.cookie === 'string' && data.cookie
        ? data.cookie
        : Object.entries(data.cookies ?? {}).map(([k, v]) => `${k}=${String(v)}`).join('; ');
      credentials.save(session.platform, 'lib', cookie);
      sessions.delete(id);
    } else if (['expired', 'failed'].includes(data?.status ?? '')) {
      sessions.delete(id);
    }
    respond(res, 200, 'success', 'OK', { source: data.source, status: data.status });
  });

  // 统一网关指标与请求日志查询（同时兼容 /music/{overview,errors,requests} 和 /gateway/{overview,errors,logs}）
  router.get(['/music/overview', '/gateway/overview'], (req, res) => {
    const filter = parseMetricsFilter(req.query);
    respond(res, 200, 'success', 'OK', metrics.overview(filter));
  });
  router.get(['/music/errors', '/gateway/errors'], (req, res) => {
    const filter = parseMetricsFilter(req.query);
    respond(res, 200, 'success', 'OK', metrics.errors(filter));
  });
  router.get(['/music/requests', '/gateway/logs'], (req, res) => {
    const filter = parseMetricsFilter(req.query);
    respond(res, 200, 'success', 'OK', metrics.listLogs(filter));
  });
  router.get('/gateway/logs/:id/detail', (req, res) => {
    const id = parseInput(z.coerce.number().int().positive(), req.params.id);
    respond(res, 200, 'success', 'OK', metrics.getLogDetail(id));
  });
  router.delete('/gateway/logs', (req, res) => {
    const input = parseInput(logCleanupSchema, req.body);
    respond(res, 200, 'success', '请求日志已清理', metrics.cleanupLogs(input));
  });

  return router;
}

function parseMetricsFilter(query: unknown) {
  const parsed = metricsFilterSchema.safeParse(query);
  if (!parsed.success) throw new ApiError(400, 'input', 'Invalid filter');
  const { from, to } = parsed.data;
  if (from !== undefined && to !== undefined && from > to) {
    throw new ApiError(400, 'input', 'Invalid time range');
  }
  return parsed.data;
}

function credentialTarget(platform: unknown, requestedAdapter: unknown) {
  if (requestedAdapter === undefined && typeof platform === 'string') {
    if (platform.startsWith('lib-')) { platform = platform.slice(4); requestedAdapter = 'lib'; }
    else if (platform === 'kg-lite') { platform = 'kg'; requestedAdapter = 'kg-lite'; }
  }
  if (
    !isPlatform(platform) ||
    (requestedAdapter !== undefined &&
      requestedAdapter !== 'lib' &&
      !(platform === 'kg' && (requestedAdapter === 'kg' || requestedAdapter === 'kg-lite')) &&
      !(platform === 'wy' && requestedAdapter === 'wy') &&
      !(platform === 'qq' && requestedAdapter === 'qq'))
  ) {
    throw new ApiError(400, 'input', 'Unknown platform or adapter');
  }
  return { platform, adapter: typeof requestedAdapter === 'string' ? requestedAdapter : '' };
}
