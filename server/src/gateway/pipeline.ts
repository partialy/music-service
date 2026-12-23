import { randomUUID } from 'node:crypto';
import express, { type Express, type RequestHandler } from 'express';
import cors from 'cors';
import type { AppConfig } from '../config/env';
import type { ServiceId, UpstreamServiceDef } from '../config/services';
import type { MusicEngineClient } from '../modules/music/engine-client';
import type { CredentialStore } from '../modules/platform-credentials/store';
import type { GatewayLogger, CacheStatus } from '../observability/logger';
import { sanitizeQuerySummary } from '../observability/logger';
import { gatewayErrorCapture, GatewayErrorCapture } from '../observability/error-detail';
import type { Outcome } from '../api/types';
import type { SystemConfigService } from '../services/system-config.service';
import type { MemoryLruCache } from './cache/memory-lru';
import type { Singleflight } from './cache/singleflight';
import { createGoRpcRouter } from './go-rpc-adapter';
import { forwardHttpRequest } from './http-forwarder';
import { handleSongMetadata } from './song-metadata';
import type { ServiceGuardRegistry } from './resilience/circuit-breaker';
import { createGatewayRateLimiter } from './resilience/rate-limiter';

export interface GatewayPipelineDeps {
  config: AppConfig;
  services: readonly UpstreamServiceDef[];
  systemConfig: SystemConfigService;
  cache: MemoryLruCache;
  singleflight: Singleflight;
  guards: ServiceGuardRegistry;
  logger: GatewayLogger;
  credentials: CredentialStore;
  goEngine: MusicEngineClient;
}

function createTraceAndLogMiddleware(
  service: ServiceId,
  mode: 'direct' | 'proxy',
  logger: GatewayLogger,
): RequestHandler {
  return (req, res, next) => {
    const start = performance.now();
    const createdAt = Date.now();
    const incomingId = req.get('x-request-id')?.trim();
    const reqId = incomingId && incomingId.length <= 64 && /^[A-Za-z0-9._-]+$/.test(incomingId)
      ? incomingId
      : randomUUID();
    res.locals.reqId = reqId;
    res.locals.cacheStatus = 'BYPASS';
    res.set('X-Request-Id', reqId);
    const capture = new GatewayErrorCapture(req, res);
    res.locals.errorCapture = capture;

    const queryIndex = req.url.indexOf('?');
    const rawQuery = queryIndex < 0 ? '' : req.url.slice(queryIndex);
    const rawPath = queryIndex < 0 ? req.url : req.url.slice(0, queryIndex);

    let saved = false;
    function save(cancelled: boolean) {
      if (saved) return;
      saved = true;
      res.off('finish', finished);
      res.off('close', closed);
      const outcome: Outcome = cancelled ? 'cancelled' : (res.locals.outcome ?? (res.statusCode < 400 ? 'success' : 'server'));
      const status = cancelled ? 499 : res.statusCode;
      const cacheStatus: CacheStatus = res.locals.cacheStatus ?? 'BYPASS';
      const route = String(res.locals.routeName ?? rawPath);
      const path = service === 'qq'
        ? route.replace(/^\/user\/[^/]+(?=\/(?:homepage|created_songlists|fav|follow|fans|music_gene)(?:\/|$))/, '/user/:id')
        : route;
      logger.record({
        reqId,
        createdAt,
        service,
        platform: res.locals.platform ?? null,
        mode,
        method: req.method,
        path,
        querySummary: sanitizeQuerySummary(rawQuery),
        status,
        outcome,
        cacheStatus,
        durationMs: Math.round(performance.now() - start),
        upstreamMs: typeof res.locals.upstreamMs === 'number' ? res.locals.upstreamMs : null,
        clientIp: req.ip ?? null,
        errorDetail: status >= 400 ? capture.snapshot(status, !cancelled) : undefined,
      });
    }
    const finished = () => save(false);
    const closed = () => save(!res.writableFinished);
    res.once('finish', finished);
    res.once('close', closed);
    next();
  };
}

/**
 * 挂载全部声明式 HTTP 子服务（必须在 express.json() 之前挂载以保留原生流式请求体）。
 */
export function mountHttpGatewayServices(app: Express, deps: GatewayPipelineDeps): void {
  const publicCors = cors({ origin: '*' });
  const rateLimit = createGatewayRateLimiter(deps.systemConfig);

  for (const service of deps.services) {
    if (service.protocol !== 'http') continue;
    const v1WrapEnvelope = service.v1WrapEnvelope ?? true;
    const mounts: Array<{ prefix: string; wrapEnvelope: boolean; proxyMode: boolean; streamDirect?: boolean }> = [
      { prefix: service.v1MountPrefix, wrapEnvelope: v1WrapEnvelope, proxyMode: false, streamDirect: service.v1StreamDirect },
      { prefix: service.v1ProxyPrefix, wrapEnvelope: v1WrapEnvelope, proxyMode: true },
    ];
    if (service.rawMountPrefix) {
      mounts.push({ prefix: service.rawMountPrefix, wrapEnvelope: false, proxyMode: false, streamDirect: true });
    }
    if (service.rawProxyPrefix) {
      mounts.push({ prefix: service.rawProxyPrefix, wrapEnvelope: false, proxyMode: true });
    }

    for (const mount of mounts) {
      const router = express.Router();
      router.use(publicCors);
      router.use(createTraceAndLogMiddleware(service.id, mount.proxyMode ? 'proxy' : 'direct', deps.logger));
      router.use(rateLimit);
      if (mount.prefix === service.v1MountPrefix || mount.prefix === service.v1ProxyPrefix) {
        router.get(['/user/favorite/songs', '/song/quality'], async (req, res) => {
          await handleSongMetadata(req, res, service, deps.guards, deps.cache, deps.singleflight, deps.systemConfig.get().cacheEnabled);
        });
      }
      router.use(async (req, res) => {
        await forwardHttpRequest(
          req,
          res,
          {
            config: deps.config,
            systemConfig: deps.systemConfig,
            cache: deps.cache,
            singleflight: deps.singleflight,
            guards: deps.guards,
            credentials: deps.credentials,
          },
          {
            service,
            mountPrefix: mount.prefix,
            wrapEnvelope: mount.wrapEnvelope,
            streamDirect: mount.streamDirect ?? false,
            proxyMode: mount.proxyMode,
          },
        );
      });
      app.use(mount.prefix, router);
    }
  }
}

/** Go RPC 在请求跟踪之后解析 JSON，从而保留解析失败的请求。 */
export function mountGoGatewayService(app: Express, deps: GatewayPipelineDeps): void {
  const goService = deps.services.find((s) => s.protocol === 'go-rpc');
  if (!goService) return;
  const publicCors = cors({ origin: '*' });
  const rateLimit = createGatewayRateLimiter(deps.systemConfig);

  const parseJson = express.json({
    limit: '1mb',
    verify: (_req, res, buffer) => {
      const capture = gatewayErrorCapture(res as express.Response);
      capture?.requestBody.append(buffer);
      capture?.finishRequestBody();
    },
  });
  const directRouter = express.Router();
  directRouter.use(publicCors);
  directRouter.use(createTraceAndLogMiddleware(goService.id, 'direct', deps.logger));
  directRouter.use(parseJson);
  directRouter.use(rateLimit);
  directRouter.use(
    createGoRpcRouter(
      {
        engine: deps.goEngine,
        systemConfig: deps.systemConfig,
        cache: deps.cache,
        singleflight: deps.singleflight,
        guards: deps.guards,
      },
      goService.v1MountPrefix,
    ),
  );
  app.use(goService.v1MountPrefix, directRouter);

  const proxyRouter = express.Router();
  proxyRouter.use(publicCors);
  proxyRouter.use(createTraceAndLogMiddleware(goService.id, 'proxy', deps.logger));
  proxyRouter.use(parseJson);
  proxyRouter.use(rateLimit);
  proxyRouter.use(
    createGoRpcRouter(
      {
        engine: deps.goEngine,
        systemConfig: deps.systemConfig,
        cache: deps.cache,
        singleflight: deps.singleflight,
        guards: deps.guards,
        credentials: deps.credentials,
      },
      goService.v1ProxyPrefix,
    ),
  );
  app.use(goService.v1ProxyPrefix, proxyRouter);
}
