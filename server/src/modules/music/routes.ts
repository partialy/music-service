import express, { type Router } from 'express';
import { ApiError } from '../../api/types';
import { canonicalPlatform } from './platforms';
import { actions } from './actions';
import { MusicEngineClient, rawSuccess } from './engine-client';
import { record, cookieMap } from './types';
import type { CredentialStore } from '../platform-credentials/store';

function containsSecret(value: unknown, secrets: string[]): boolean {
  if (typeof value === 'string') return secrets.some(secret => secret.length >= 4 && value.includes(secret));
  if (Array.isArray(value)) return value.some(item => containsSecret(item, secrets));
  if (value && typeof value === 'object') return Object.entries(value).some(([key, item]) =>
    /^(cookie|cookies|authorization|access_token|refresh_token|client_secret)$/i.test(key) || containsSecret(item, secrets));
  return false;
}

export function musicRouter(engine: MusicEngineClient, managed?: CredentialStore): Router {
  const router = express.Router();
  router.get('/platform/list', async (_req, res) => {
    res.locals.routeName = '/platform/list';
    rawSuccess(res, await engine.platforms());
  });
  for (const entry of actions) {
    if (managed && !entry.proxy) continue;
    const handler: express.RequestHandler = async (req, res) => {
      res.locals.routeName = entry.path;
      const input = entry.method === 'POST' ? record(req.body) : record(req.query);
      const platform = canonicalPlatform(input.platform);
      if (!platform) throw new ApiError(400, 'input', 'Unknown platform');
      res.locals.platform = platform;
      const { platform: _platform, credential: _credential, cookie: _cookie, ...params } = input;
      if (_credential !== undefined || _cookie !== undefined) throw new ApiError(400, 'input', 'Use X-Music-Credential header');
      for (const key of ['page', 'limit']) {
        if (typeof params[key] === 'string' && /^\d+$/.test(params[key] as string)) params[key] = Number(params[key]);
      }
      const credential = managed ? managed.readRaw(platform, 'lib') : req.get('X-Music-Credential') ?? req.get('Cookie') ?? '';
      if (credential.length > 16384 || /[\r\n]/.test(credential)) throw new ApiError(400, 'input', 'Invalid credential');
      res.set('Cache-Control', 'no-store');
      const raw = await engine.invoke(platform, entry.action, params, credential, String(res.getHeader('X-Request-Id') ?? ''));
      if (managed && containsSecret(JSON.parse(raw), [credential, ...Object.values(cookieMap(credential))])) {
        throw new ApiError(502, 'upstream', 'Unsafe managed response');
      }
      rawSuccess(res, raw);
    };
    if (entry.method === 'GET') router.get(entry.path, handler); else router.post(entry.path, handler);
  }
  return router;
}
