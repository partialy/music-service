import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { createMusicAdminRoutes } from './api/admin/music-routes';
import { createAdminRoutes } from './api/admin/routes';
import { ApiError, respond } from './api/types';
import type { AppConfig } from './config/env';
import type { UpstreamServiceDef } from './config/services';
import type { MemoryLruCache } from './gateway/cache/memory-lru';
import type { Singleflight } from './gateway/cache/singleflight';
import { mountGoGatewayService, mountHttpGatewayServices } from './gateway/pipeline';
import type { ServiceGuardRegistry } from './gateway/resilience/circuit-breaker';
import type { ServiceHealthMonitor } from './gateway/resilience/health-monitor';
import { createAdminCorsMiddleware, createAdminHtmlGuard } from './gateway/security/embed-guard';
import { operationAuditMiddleware } from './middleware/operation-audit.middleware';
import { MusicEngineClient } from './modules/music/engine-client';
import { upstreamDocsRouter } from './modules/music/upstream-docs';
import { CredentialStore } from './modules/platform-credentials/store';
import { gatewayErrorCapture } from './observability/error-detail';
import type { GatewayLogger } from './observability/logger';
import type { GatewayMetricsService } from './observability/metrics';
import { ApiDocsService } from './services/api-docs.service';
import { DatabaseBackupService } from './services/database-backup.service';
import { OperationLogService } from './services/operation-log.service';
import { SystemConfigService } from './services/system-config.service';
import { SystemStatusService } from './services/system-status.service';

export interface AppServices {
  services: readonly UpstreamServiceDef[];
  systemConfig: SystemConfigService;
  operationLogs: OperationLogService;
  backups: DatabaseBackupService;
  status: SystemStatusService;
  apiDocs: ApiDocsService;
  cache: MemoryLruCache;
  singleflight: Singleflight;
  guards: ServiceGuardRegistry;
  healthMonitor: ServiceHealthMonitor;
  logger: GatewayLogger;
  metrics: GatewayMetricsService;
}

export function createApp(config: AppConfig, appServices: AppServices, db: Database.Database) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustedProxies) app.set('trust proxy', config.trustedProxies);

  // 关闭 helmet 默认 X-Frame-Options，交由 embed-guard 与 upstream-docs 精确控制 frame-ancestors
  const secureHeaders = helmet({ frameguard: false });
  const httpHeaders = helmet({
    frameguard: false,
    contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } },
  });
  app.use((req, res, next) => (req.secure ? secureHeaders : httpHeaders)(req, res, next));

  // 原版子服务 Docsify 文档路由
  app.use('/upstream-docs', upstreamDocsRouter(config));
  app.get(['/qq/swagger', '/qq/docs', '/qq/redoc', '/api/v1/qq/swagger', '/api/v1/qq/docs', '/api/v1/qq/redoc'], (_req, res) => res.redirect(308, '/upstream-docs/qq/docs/'));

  // 健康检查
  app.get(['/health', '/api/v1/health'], (_req, res) => {
    const ready = appServices.status.isReady();
    respond(
      res,
      ready ? 200 : 503,
      ready ? 'success' : 'server',
      ready ? 'OK' : 'Unavailable',
      { status: ready ? 'ok' : 'unavailable' },
    );
  });

  const credentials = new CredentialStore(db, config.cookieKey);
  const goEngine = new MusicEngineClient(config);

  const gatewayDeps = {
    config,
    services: appServices.services,
    systemConfig: appServices.systemConfig,
    cache: appServices.cache,
    singleflight: appServices.singleflight,
    guards: appServices.guards,
    logger: appServices.logger,
    credentials,
    goEngine,
  };

  // 1. 在 express.json() 之前挂载 HTTP 全量转发子服务，保留原生流式请求体
  mountHttpGatewayServices(app, gatewayDeps);

  // 2. Go RPC 子服务在路由内部解析 JSON，便于采集解析失败详情
  mountGoGatewayService(app, gatewayDeps);
  app.use(express.json({ limit: '1mb' }));

  // 3. 管理接口（无内置认证，由前置网关统一鉴权；支持白名单 CORS 供外部 Admin 集成）
  app.use('/api/v1/admin', createAdminCorsMiddleware(config.adminEmbedAllowOrigins));
  app.use('/api/v1/admin', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.use('/api/v1/admin', operationAuditMiddleware(appServices.operationLogs));
  app.use(
    '/api/v1/admin',
    createMusicAdminRoutes({
      config,
      services: appServices.services,
      credentials,
      engine: goEngine,
      healthMonitor: appServices.healthMonitor,
      guards: appServices.guards,
      cache: appServices.cache,
      metrics: appServices.metrics,
    }),
  );
  app.use(
    '/api/v1/admin',
    createAdminRoutes(
      appServices.systemConfig,
      appServices.operationLogs,
      appServices.backups,
      appServices.status,
      appServices.apiDocs,
    ),
  );

  app.use('/api/v1', (_req, res) => {
    res.status(404).json({ code: -1, msg: '接口不存在', data: null, success: false });
  });

  // 4. 本地一体托管 Admin 静态产物（仅允许白名单内 iframe 内嵌，禁止浏览器直接打开）
  const adminIndex = path.join(config.adminDir, 'index.html');
  if (fs.existsSync(adminIndex)) {
    const htmlGuard = createAdminHtmlGuard(config);
    app.get(['/', '/index.html'], htmlGuard, (_req, res) => {
      res.set('Cache-Control', 'no-store').sendFile(adminIndex);
    });
    app.use(express.static(config.adminDir, { index: false }));
    app.get('/{*route}', (req, res, next) => {
      if (path.extname(req.path)) return next();
      return htmlGuard(req, res, () => {
        res.set('Cache-Control', 'no-store').sendFile(adminIndex);
      });
    });
  }

  const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
    gatewayErrorCapture(res)?.recordError(error);
    if (res.headersSent) return next(error);
    if (error instanceof ApiError) {
      res.locals.outcome = error.outcome;
      res.status(error.status).json({
        code: error.code,
        msg: error.message,
        data: error.data,
        success: false,
      });
      return;
    }
    if (error instanceof SyntaxError && 'body' in error) {
      res.locals.outcome = 'input';
      res.status(400).json({
        code: -1,
        msg: '请求 JSON 格式错误',
        data: { fieldErrors: { body: ['请求 JSON 格式错误'] } },
        success: false,
      });
      return;
    }
    if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.too.large') {
      res.locals.outcome = 'input';
      res.status(413).json({
        code: -1,
        msg: '请求内容超过大小限制',
        data: null,
        success: false,
      });
      return;
    }
    res.locals.outcome = 'server';
    console.error('未处理的服务端错误', error);
    res.status(500).json({ code: -1, msg: '服务器内部错误', data: null, success: false });
  };
  app.use(errorHandler);
  return app;
}
