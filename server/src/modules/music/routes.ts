import express, { type Router } from 'express';
import { ApiError } from '../../api/types';
import { canonicalPlatform } from './platforms';
import { actions } from './actions';
import { MusicEngineClient, rawSuccess } from './engine-client';
import { record, cookieMap } from './types';
import { scopedCookie } from './js-proxy';
import type { CredentialStore } from '../platform-credentials/store';

function containsSecret(value: unknown, secrets: string[]): boolean {
  if (typeof value === 'string') return secrets.some(secret => secret.length >= 4 && value.includes(secret));
  if (Array.isArray(value)) return value.some(item => containsSecret(item, secrets));
  if (value && typeof value === 'object') return Object.entries(value).some(([key, item]) =>
    /^(cookie|cookies|authorization|access_token|refresh_token|client_secret)$/i.test(key) || containsSecret(item, secrets));
  return false;
}

function appendGoCookies(res: express.Response, cookies: string[]) {
  const values = cookies.map(cookie => scopedCookie(cookie, '/api/v1/lib')).filter((v): v is string => Boolean(v));
  if (values.length) res.setHeader('Set-Cookie', values);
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
      if (entry.action === 'song.lyric.qq' && platform !== 'qq') throw new ApiError(400, 'input', 'QQ lyrics require qq platform');
      res.locals.platform = platform;
      const { platform: _platform, credential: _credential, cookie: _cookie, ...params } = input;
      if (_credential !== undefined || _cookie !== undefined) throw new ApiError(400, 'input', 'Use X-Music-Credential header');
      for (const key of ['page', 'limit']) {
        if (typeof params[key] === 'string' && /^\d+$/.test(params[key] as string)) params[key] = Number(params[key]);
      }
      const caller = req.get('X-Music-Credential')?.trim() || req.get('Cookie')?.trim() || '';
      const usingManaged = Boolean(managed && !caller);
      const credential = caller || (managed ? managed.readRaw(platform, 'lib') : '');
      if (credential.length > 16384 || /[\r\n]/.test(credential)) throw new ApiError(400, 'input', 'Invalid credential');
      res.set('Cache-Control', 'no-store');
      let result: Awaited<ReturnType<MusicEngineClient['invokeWithCookies']>>;
      try {
        result = await engine.invokeWithCookies(platform, entry.action, params, credential,
          String(res.getHeader('X-Request-Id') ?? ''), !managed);
      } catch (error) {
        if (!managed && error instanceof ApiError && 'cookies' in error && Array.isArray(error.cookies)) {
          appendGoCookies(res, error.cookies.filter((v): v is string => typeof v === 'string'));
        }
        throw error;
      }
      const raw = result.raw;
      if (usingManaged && containsSecret(JSON.parse(raw), [credential, ...Object.values(cookieMap(credential))])) {
        throw new ApiError(502, 'upstream', 'Unsafe managed response');
      }
      if (!managed) appendGoCookies(res, result.cookies);
      rawSuccess(res, raw);
    };
    if (entry.method === 'GET') router.get(entry.path, handler); else router.post(entry.path, handler);
  }
  return router;
}
