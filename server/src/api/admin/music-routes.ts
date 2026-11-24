import express from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { ApiError, respond } from '../types';
import type { CredentialStore } from '../../modules/platform-credentials/store';
import { isPlatform } from '../../modules/music/platforms';
import { callKg } from '../../modules/kg/gateway';

const filters = z.object({
  from: z.coerce.number().int().nonnegative().optional(),
  to: z.coerce.number().int().nonnegative().optional(),
  module: z.enum(['kg', 'lib']).optional(),
  platform: z.string().max(32).optional(),
  mode: z.enum(['direct', 'proxy']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export function createMusicAdminRoutes(db: Database.Database, credentials: CredentialStore, timeout: number) {
  const router = express.Router();
  router.get('/credentials', (_req, res) => respond(res, 200, 'success', 'OK', credentials.list()));
  router.put('/credentials/:platform', (req, res) => {
    const { platform, adapter } = credentialTarget(req.params.platform, req.query.adapter);
    const parsed = z.object({ cookie: z.string().min(1).max(16384) }).safeParse(req.body);
    if (!parsed.success) throw new ApiError(400, 'input', 'Invalid Cookie');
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
    if (platform !== 'kg' || adapter === 'lib') throw new ApiError(503, 'server', 'Music engine is not connected');
    const cookie = credentials.read(platform, adapter);
    const result = await callKg('/search', { keywords: 'music', type: 'song' }, cookie, timeout);
    respond(res, result.status, result.outcome, result.outcome === 'success' ? 'Upstream reachable' : 'Upstream rejected the request', null);
  });
  router.get(['/music/overview', '/music/errors', '/music/requests'], (req, res) => {
    const parsed = filters.safeParse(req.query);
    if (!parsed.success) throw new ApiError(400, 'input', 'Invalid filter');
    const { from = Date.now() - 86400000, to = Date.now(), module, platform, mode, limit, offset } = parsed.data;
    if (from > to) throw new ApiError(400, 'input', 'Invalid time range');
    const clauses = ['created_at BETWEEN ? AND ?'];
    const bindings: (string | number)[] = [from, to];
    for (const [key, value] of Object.entries({ module, platform, mode })) {
      if (value === undefined) continue;
      clauses.push(key + ' = ?');
      bindings.push(value);
    }
    const where = clauses.join(' AND ');
    if (req.path === '/music/requests') {
      const list = db.prepare('SELECT * FROM request_logs WHERE ' + where + ' ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?')
        .all(...bindings, limit, offset);
      const { total } = db.prepare('SELECT COUNT(*) AS total FROM request_logs WHERE ' + where).get(...bindings) as { total: number };
      return respond(res, 200, 'success', 'OK', { list, total, limit, offset, hasMore: offset + list.length < total });
    }
    const failed = "outcome IN ('upstream','timeout','credentials','server')";
    if (req.path === '/music/errors') {
      const list = db.prepare('SELECT module, platform, route, outcome, COUNT(*) AS total FROM request_logs WHERE ' + where +
        ' AND ' + failed + ' GROUP BY module, platform, route, outcome ORDER BY total DESC LIMIT ? OFFSET ?')
        .all(...bindings, limit, offset);
      return respond(res, 200, 'success', 'OK', list);
    }
    const stats = db.prepare("SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE outcome='success') AS succeeded, COUNT(*) FILTER (WHERE " +
      failed + ") AS failed, COUNT(*) FILTER (WHERE outcome='input') AS inputErrors, COUNT(*) FILTER (WHERE outcome='cancelled') AS cancelled FROM request_logs WHERE " + where)
      .get(...bindings) as { total: number; succeeded: number; failed: number };
    const sample = stats.total ? db.prepare('SELECT duration_ms FROM request_logs WHERE ' + where + ' ORDER BY duration_ms LIMIT 1 OFFSET ?')
      .get(...bindings, Math.ceil(stats.total * 0.95) - 1) as { duration_ms: number } | undefined : undefined;
    const totalClassified = stats.failed + stats.succeeded;
    const trend = db.prepare("SELECT CAST(created_at / 3600000 AS INTEGER)*3600000 AS hour, COUNT(*) AS total, COUNT(*) FILTER (WHERE " +
      failed + ') AS failed FROM request_logs WHERE ' + where + ' GROUP BY hour ORDER BY hour').all(...bindings);
    return respond(res, 200, 'success', 'OK', {
      ...stats, p95Ms: sample?.duration_ms ?? null, errorRate: totalClassified ? stats.failed / totalClassified : 0, trend,
    });
  });
  return router;
}

function credentialTarget(platform: unknown, requestedAdapter: unknown) {
  if (!isPlatform(platform) || (requestedAdapter !== undefined && requestedAdapter !== 'lib' && !(platform === 'kg' && requestedAdapter === 'kg'))) {
    throw new ApiError(400, 'input', 'Unknown platform or adapter');
  }
  return { platform, adapter: typeof requestedAdapter === 'string' ? requestedAdapter : '' };
}
