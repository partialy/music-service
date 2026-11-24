import fs from 'node:fs';
import path from 'node:path';
import type Database from 'better-sqlite3';
import express, { type ErrorRequestHandler } from 'express';
import helmet from 'helmet';
import { ApiError, respond } from './api/types';
import type { Config } from './config';
import { musicRouter } from './modules/music/routes';
import { CredentialStore } from './modules/platform-credentials/store';
import { requestLogger } from './modules/observability/log';
import { adminRouter } from './api/admin/routes';

export function createApp(config: Config, db: Database.Database): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  const api = express.Router();
  const credentials = new CredentialStore(db, config.COOKIE_ENCRYPTION_KEY);
  api.use(requestLogger(db));
  api.use(express.json({ limit: '1mb' }));
  api.use(express.urlencoded({ extended: false, limit: '1mb' }));
  api.get('/health', (_req, res) => {
    db.prepare('SELECT 1').get();
    respond(res, 200, 'success', 'OK', { status: 'ok' });
  });
  api.use('/kg', musicRouter('kg', config.UPSTREAM_TIMEOUT_MS));
  api.use('/lib', musicRouter('lib', config.UPSTREAM_TIMEOUT_MS));
  api.use('/admin', adminRouter(db, credentials, config.UPSTREAM_TIMEOUT_MS));
  api.use('/proxy/kg', musicRouter('kg', config.UPSTREAM_TIMEOUT_MS, credentials.read.bind(credentials)));
  api.use('/proxy/lib', musicRouter('lib', config.UPSTREAM_TIMEOUT_MS, credentials.read.bind(credentials)));
  api.use((_req, res) => respond(res, 404, 'input', 'Route not found', null));
  app.use('/api/v1', api);

  const index = path.join(config.ADMIN_DIR, 'index.html');
  if (fs.existsSync(index)) {
    app.use('/admin', express.static(config.ADMIN_DIR, { fallthrough: true }));
    app.get('/admin/{*route}', (req, res, next) => {
      if (path.extname(req.path)) return next();
      return res.sendFile(index);
    });
  }
  app.use(handleError);
  return app;
}

const handleError: ErrorRequestHandler = (error: unknown, _req, res, next) => {
  if (res.headersSent) return next(error);
  if (error instanceof ApiError) return respond(res, error.status, error.outcome, error.message, null);
  if (typeof error === 'object' && error && 'status' in error && (error.status === 400 || error.status === 413)) {
    return respond(res, error.status, 'input', 'Invalid request body', null);
  }
  return respond(res, 500, 'server', 'Internal server error', null);
};
