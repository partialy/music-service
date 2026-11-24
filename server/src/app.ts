import fs from 'node:fs';
import path from 'node:path';
import { upstreamDocsRouter } from './modules/music/upstream-docs';
import { wyRouter } from './modules/music/wy-routes';
import { WyClient } from './modules/music/wy-client';
import { kgRouter } from './modules/music/kg-routes';
import { KgClient } from './modules/music/kg-client';
import { musicRouter } from './modules/music/routes';
import { MusicEngineClient } from './modules/music/engine-client';
import { CredentialStore } from './modules/platform-credentials/store';
import { requestLogger } from './modules/observability/log';
import { createMusicAdminRoutes } from './api/admin/music-routes';
import { ApiError as MusicError, respond } from './api/types';
import express, { type ErrorRequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { AppConfig } from './config/env';
import { ApiError } from './api/api-error';
import { ApiCode } from './api/codes';
import { createAdminRoutes } from './api/admin/routes';
import { createPublicRoutes } from './api/public-routes';
import { SystemConfigService } from './services/system-config.service';
import { requestLogMiddleware } from './middleware/request-log.middleware';
import type Database from 'better-sqlite3';
import { ConfigService } from './services/config.service';
import { SiteSettingsService } from './services/site-settings.service';
import { RequestLogService } from './services/request-log.service';
import { FileService } from './services/file.service';
import { MenuService } from './services/menu.service';
import { VisitService } from './services/visit.service';
import { DashboardService } from './services/dashboard.service';
import { OperationLogService } from './services/operation-log.service';
import { operationAuditMiddleware } from './middleware/operation-audit.middleware';
import { DatabaseBackupService } from './services/database-backup.service';
import { SystemStatusService } from './services/system-status.service';
import { requestRateLimit, setRateLimitEnabled } from './middleware/rate-limit.middleware';
import { DictionaryService } from './services/dictionary.service';
import { createDictionaryRoutes } from './api/dictionary-routes';
import { createAdminDictionaryRoutes } from './api/admin/dictionary-routes';
import { UploadSettingsService } from './services/upload-settings.service';
import { createUploadRoutes } from './api/upload-routes';
import { ApiDocsService } from './services/api-docs.service';

interface AppServices {
  systemConfig: SystemConfigService;
  configs: ConfigService;
  siteSettings: SiteSettingsService;
  requestLogs: RequestLogService;
  files: FileService;
  menus: MenuService;
  visits: VisitService;
  dashboard: DashboardService;
  operationLogs: OperationLogService;
  backups: DatabaseBackupService;
  status: SystemStatusService;
  dictionaries: DictionaryService;
  uploadSettings: UploadSettingsService;
  apiDocs: ApiDocsService;
}

export function createApp(config: AppConfig, services: AppServices, db: Database.Database) {
  const app = express();
  app.disable('x-powered-by');
  setRateLimitEnabled(config.nodeEnv !== 'development');
  if (config.trustedProxies) app.set('trust proxy', config.trustedProxies);
  app.use(helmet());
  app.use('/upstream-docs', upstreamDocsRouter(config));
  app.get('/api/v1/health', (_req, res) => {
    const ready = services.status.isReady();
    respond(res, ready ? 200 : 503, ready ? 'success' : 'server', ready ? 'OK' : 'Unavailable',
      { status: ready ? 'ok' : 'unavailable' });
  });
  app.use('/api/v1', requestLogger(db));
  app.use('/api/v1', requestLogMiddleware(services.systemConfig, db));
  const adminOrigins = new Set([config.adminOrigin]);
  if (config.nodeEnv === 'development') {
    const configuredOrigin = new URL(config.adminOrigin);
    const loopbackHosts = ['localhost', '127.0.0.1', '[::1]'];
    if (loopbackHosts.includes(configuredOrigin.hostname)) {
      for (const hostname of loopbackHosts) {
        configuredOrigin.hostname = hostname;
        adminOrigins.add(configuredOrigin.origin);
      }
    }
  }
  const adminCors = cors({
    origin(origin, callback) {
      if (!origin || adminOrigins.has(origin)) return callback(null, true);
      callback(new ApiError(403, ApiCode.Failure, '跨域来源未被允许'));
    },
  });
  const publicCors = cors({ origin: '*' });
  app.use((req, res, next) => {
    const publicPath = /^\/api\/v1\/(?:lib|kg|kg-lite|wy)(?:\/|$)/.test(req.path) || req.path === '/api/v1/visits' ||
      req.path.startsWith('/api/v1/uploads/') ||
      req.path === '/api/v1/site-settings' || req.path === '/api/v1/dictionaries' ||
      /^\/api\/v1\/files\/[^/]+\/content$/.test(req.path) ||
      /^\/api\/v1\/site-settings\/(admin|client)\/icon$/.test(req.path);
    if (publicPath && !req.path.startsWith('/api/v1/admin/')) return publicCors(req, res, next);
    if (req.get('origin') === `${req.protocol}://${req.get('host')}`) return next();
    return adminCors(req, res, next);
  });
  app.use(express.json({ limit: '1mb' }));
  app.use('/api/v1/visits', requestRateLimit(60, 60_000));
  app.use('/api/v1/admin', operationAuditMiddleware(services.operationLogs));
  const credentials = new CredentialStore(db, config.cookieKey);
  const engine = new MusicEngineClient(config);
  app.use('/api/v1/lib', musicRouter(engine));
  app.use('/api/v1/proxy/lib', musicRouter(engine, credentials));
  const kg = new KgClient(config);
  app.use('/api/v1/kg', kgRouter(kg));
  app.use('/api/v1/proxy/kg', kgRouter(kg, credentials));
  const wy = new WyClient(config);
  app.use('/api/v1/wy', wyRouter(wy));
  app.use('/api/v1/proxy/wy', wyRouter(wy, credentials));
  const kgLite = new KgClient(config, 'kg-lite');
  app.use('/api/v1/kg-lite', kgRouter(kgLite));
  app.use('/api/v1/proxy/kg-lite', kgRouter(kgLite, credentials));
  app.use('/api/v1/admin', createMusicAdminRoutes(db, credentials, engine, config.musicAdminToken, kg, wy, kgLite));
  app.use('/api/v1/admin', createAdminRoutes(
    services.systemConfig, services.configs,
    services.siteSettings, services.requestLogs, services.files, services.menus, services.dashboard, services.visits,
    services.operationLogs, services.backups, services.status, services.uploadSettings, services.apiDocs,
  ));
  app.use('/api/v1/admin/dictionaries', createAdminDictionaryRoutes(services.dictionaries));
  app.use('/api/v1/dictionaries', createDictionaryRoutes(services.dictionaries));
  app.use('/api/v1/uploads', createUploadRoutes(services.files));
  app.use('/api/v1', createPublicRoutes(services.siteSettings, services.files, services.visits));
  app.use('/api/v1', (_req, res) => {
    res.status(404).json({ code: -1, msg: '接口不存在', data: null, success: false });
  });

  const adminIndex = path.join(config.adminDir, 'index.html');
  if (fs.existsSync(adminIndex)) {
    app.use(express.static(config.adminDir));
    app.get('/{*route}', (req, res, next) => {
      if (path.extname(req.path)) return next();
      return res.sendFile(adminIndex);
    });
  }

  const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof MusicError) return respond(res, error.status, error.outcome, error.message, null);
    if (error instanceof ApiError) {
      res.status(error.status).json({
        code: -1,
        msg: error.message,
        data: error.data,
        success: false,
      });
      return;
    }
    if (error instanceof SyntaxError && 'body' in error) {
      res.status(400).json({
        code: -1,
        msg: '请求 JSON 格式错误',
        data: { fieldErrors: { body: ['请求 JSON 格式错误'] } },
        success: false,
      });
      return;
    }
    if (typeof error === 'object' && error !== null && 'type' in error && error.type === 'entity.too.large') {
      res.status(413).json({ code: -1, msg: '请求内容超过大小限制', data: { fieldErrors: { file: ['文件超过接口大小限制'] } }, success: false });
      return;
    }
    console.error('未处理的服务端错误', error);
    res.status(500).json({ code: -1, msg: '服务器内部错误', data: null, success: false });
  };
  app.use(errorHandler);
  return app;
}
