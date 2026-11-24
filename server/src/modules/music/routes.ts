import express, { type Request, type Router } from 'express';
import { ApiError, respond } from '../../api/types';
import { callKg, managedKgRoutes } from '../kg/gateway';
import { kgRoutes } from '../kg/route-manifest';
import { isPlatform } from './platforms';
import { cookieMap, record, type Cookies } from './types';

export type ReadCookie = (platform: string, adapter: string) => Cookies;
export function musicRouter(kind: 'kg' | 'lib', timeout: number, managed?: ReadCookie): Router {
  const router = express.Router();
  if (kind === 'lib') {
    router.use((req, res) => {
      res.locals.routeName = req.path;
      if (isPlatform(req.query.platform)) res.locals.platform = req.query.platform;
      respond(res, 503, 'server', 'Music engine is not connected', null);
    });
    return router;
  }
  if (!managed) router.use(express.raw({ type: 'application/octet-stream', limit: '50mb' }));
  router.use(async (req, res) => {
    const route = req.path;
    if (managed && (req.method !== 'GET' && req.method !== 'HEAD' || !managedKgRoutes.has(route))) {
      throw new ApiError(404, 'input', 'Route not found');
    }
    if (!Object.hasOwn(kgRoutes, route)) throw new ApiError(404, 'input', 'Route not found');
    const body = Buffer.isBuffer(req.body) ? { data: req.body } : record(req.body);
    const { cookie: _cookie, ...input } = { ...record(req.query), ...body };
    const platform = 'kg';
    res.locals.platform = platform;
    res.locals.routeName = route;
    const cookies = managed ? managed(platform, kind) : getCookies(req);
    const result = await callKg(route, input, cookies, timeout);
    if (!managed && !input.noCookie && result.cookies?.length) res.append('Set-Cookie', result.cookies);
    if (managed || Object.keys(cookies).length) res.set('Cache-Control', 'no-store');
    respond(res, result.status, result.outcome, result.outcome === 'success' ? 'OK' : 'Upstream request failed',
      managed ? redact(result.data, Object.values(cookies)) : result.data);
  });
  return router;
}

function getCookies(req: Request): Cookies {
  const explicit = record(req.body).cookie ?? req.query.cookie;
  return { ...cookieMap(req.headers.cookie), ...cookieMap(explicit) };
}

function redact(value: unknown, secrets: string[]): unknown {
  if (Array.isArray(value)) return value.map((item) => redact(item, secrets));
  if (typeof value === 'string') return secrets.some((secret) => secret.length >= 4 && value.includes(secret)) ? '[redacted]' : value;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !/^(?:cookie|set-cookie|token|authorization|access_token|refresh_token)$/i.test(key))
      .map(([key, item]) => [key, redact(item, secrets)]));
  }
  return value;
}
