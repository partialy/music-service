import express from 'express';
import type Database from 'better-sqlite3';
import { z } from 'zod';
import { ApiError, respond } from '../types';
import type { CredentialStore } from '../../modules/platform-credentials/store';
import { isPlatform } from '../../modules/music/platforms';
import type { WyClient } from '../../modules/music/wy-client';
import type { KgClient } from '../../modules/music/kg-client';
import type { MusicEngineClient } from '../../modules/music/engine-client';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { createQqUserLoginRouter } from '../../modules/music/qq-user-login';

const filters = z.object({
  from: z.coerce.number().int().nonnegative().optional(),
  to: z.coerce.number().int().nonnegative().optional(),
  module: z.enum(['kg', 'kg-lite', 'lib', 'wy']).optional(),
  platform: z.string().max(32).optional(),
  mode: z.enum(['direct', 'proxy']).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export function createMusicAdminRoutes(db: Database.Database, credentials: CredentialStore, engine: MusicEngineClient, adminToken?: string, kg?: KgClient, wy?: WyClient, kgLite?: KgClient) {
  const router = express.Router();
  router.use('/music/user-login/qq', createQqUserLoginRouter(engine, adminToken));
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

  router.get('/music/engine/wy', async (_req,res) => respond(res,200,'success','OK',{available: await wy?.health() ?? false,version:'4.34.1',upstream:'f653cc3ba2b5d63a098d7e7c3e077796848fad94'}));
  router.get('/music/engine/kg-lite', async (_req,res) => respond(res,200,'success','OK',{available: await kgLite?.health() ?? false,version:'1.6.3',upstream:'786fe07514b99158d19b24f7f5cea11977a1db67',platform:'lite'}));
  router.get('/music/engine/kg', async (_req,res) => respond(res,200,'success','OK',{available: await kg?.health() ?? false,version:'1.6.3',upstream:'786fe07514b99158d19b24f7f5cea11977a1db67'}));
  router.get('/music/engine', async (_req, res) => {
    try { respond(res, 200, 'success', 'OK', { available: true, ...(await engine.health() as object) }); }
    catch { respond(res, 200, 'success', 'OK', { available: false }); }
  });
  router.post('/credentials/:platform/test', async (req, res) => {
    const { platform, adapter } = credentialTarget(req.params.platform, req.query.adapter);
    if (adapter === 'wy') {
      if (!wy) throw new ApiError(503,'server','WY engine unavailable');
      const credential = credentials.readRaw('wy','wy',true);
      const result = JSON.parse(await wy.call('/search',new URLSearchParams({keywords:'music',type:'1'}),credential));
      if (result?.code !== 200) throw new ApiError(502,'upstream','WY search failed');
      return respond(res,200,'success','Upstream reachable',null);
    }
    if (adapter === 'kg' || adapter === 'kg-lite') {
      const client = adapter === 'kg-lite' ? kgLite : kg;
      if (!client) throw new ApiError(503,'server','KG engine unavailable');
      const credential = credentials.readRaw('kg',adapter,true);
      const result = JSON.parse(await client.call('/search',new URLSearchParams({keywords:'music',type:'song'}),credential));
      if (result?.status === 0 || result?.error_code > 0) throw new ApiError(502,'upstream','KG search failed');
      return respond(res,200,'success','Upstream reachable',null);
    }
    const credential = credentials.readRaw(platform, adapter || 'lib');
    await engine.invoke(platform, 'song.search', { keyword: 'music' }, credential);
    respond(res, 200, 'success', 'Upstream reachable', null);
  });
  const sessions = new Map<string, { platform: string; key: string; loginType: string; expires: number; checking?: boolean }>();
  function guard(req: express.Request) {
    const provided = req.get('X-Music-Admin-Token') ?? '';
    if (!adminToken || Buffer.byteLength(provided) !== Buffer.byteLength(adminToken) ||
      !timingSafeEqual(Buffer.from(provided), Buffer.from(adminToken))) throw new ApiError(403, 'input', 'Music admin token required');
  }
  router.post('/music/login/create', async (req, res) => {
    guard(req);
    const { platform } = credentialTarget(req.body?.platform, 'lib');
    const loginType = req.body?.loginType ?? '';
    if (typeof loginType !== 'string' || !['', 'qq', 'wx'].includes(loginType)) throw new ApiError(400, 'input', 'Invalid login type');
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
    guard(req);
    const id = req.body?.sessionId;
    const session = typeof id === 'string' ? sessions.get(id) : undefined;
    if (!session || session.expires <= Date.now()) throw new ApiError(400, 'input', 'Login session expired');
    if (session.checking) throw new ApiError(409, 'input', 'Login check already in progress');
    session.checking = true;
    let data;
    try { data = JSON.parse(await engine.invoke(session.platform, 'login.check', { loginType: session.loginType, key: session.key })); }
    finally { session.checking = false; }
    if (data?.status === 'success') {
      const cookie = typeof data.cookie === 'string' && data.cookie ? data.cookie :
        Object.entries(data.cookies ?? {}).map(([k, v]) => k + '=' + String(v)).join('; ');
      credentials.save(session.platform, 'lib', cookie);
      sessions.delete(id);
    } else if (['expired', 'failed'].includes(data?.status)) sessions.delete(id);
    respond(res, 200, 'success', 'OK', { source: data.source, status: data.status });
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
  if (requestedAdapter === undefined && typeof platform === 'string') {
    if (platform.startsWith('lib-')) { platform = platform.slice(4); requestedAdapter = 'lib'; }
    else if (platform === 'kg-lite') { platform = 'kg'; requestedAdapter = 'kg-lite'; }
  }
  if (!isPlatform(platform) || (requestedAdapter !== undefined && requestedAdapter !== 'lib' && !(platform === 'kg' && (requestedAdapter === 'kg' || requestedAdapter === 'kg-lite')) && !(platform === 'wy' && requestedAdapter === 'wy'))) {
    throw new ApiError(400, 'input', 'Unknown platform or adapter');
  }
  return { platform, adapter: typeof requestedAdapter === 'string' ? requestedAdapter : '' };
}
