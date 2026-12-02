import express, { type Router } from 'express';
import { ApiError } from '../api/types';
import { actions } from '../modules/music/actions';
import { MusicEngineClient, rawSuccess } from '../modules/music/engine-client';
import { canonicalPlatform } from '../modules/music/platforms';
import { record } from '../modules/music/types';
import type { CredentialStore } from '../modules/platform-credentials/store';
import type { SystemConfigService } from '../services/system-config.service';
import type { MemoryLruCache } from './cache/memory-lru';
import {
  buildCacheKey,
  classifyCacheTier,
  hashStableBody,
  isCacheablePayload,
  resolveTtlSec,
  type CredentialScope,
} from './cache/rules';
import type { Singleflight } from './cache/singleflight';
import type { ServiceGuardRegistry } from './resilience/circuit-breaker';
import { scopedCookie } from './security/cookie-scope';
import { containsLeakedSecret, extractCredentialSecrets } from './security/response-guard';

export interface GoRpcAdapterDeps {
  engine: MusicEngineClient;
  systemConfig: SystemConfigService;
  cache: MemoryLruCache;
  singleflight: Singleflight;
  guards: ServiceGuardRegistry;
  credentials?: CredentialStore;
}

function appendGoCookies(res: express.Response, cookies: string[], mountPrefix: string): void {
  const values = cookies
    .map((cookie) => scopedCookie(cookie, mountPrefix))
    .filter((v): v is string => Boolean(v));
  if (values.length) res.setHeader('Set-Cookie', values);
}

/**
 * 保留 music-go 内部 /invoke 协议不变，在网关侧接入统一缓存、Singleflight、并发熔断、日志与安全扫描。
 */
export function createGoRpcRouter(deps: GoRpcAdapterDeps, mountPrefix: string): Router {
  const router = express.Router();
  const managed = deps.credentials;

  router.get('/platform/list', async (_req, res) => {
    res.locals.routeName = '/platform/list';
    const settings = deps.systemConfig.get();
    const tier = classifyCacheTier('GET', '/platform/list', 'anonymous', false);
    const ttlSec = resolveTtlSec(tier, settings);
    const cacheable = ttlSec > 0;
    const cacheKey = cacheable
      ? buildCacheKey({ service: 'lib', scope: 'anonymous', method: 'GET', path: '/platform/list', query: '' })
      : '';

    if (cacheable) {
      const hit = deps.cache.get(cacheKey);
      if (hit) {
        res.locals.cacheStatus = 'HIT';
        res.locals.upstreamMs = 0;
        res.set('X-Cache', 'HIT');
        res.set('X-Cache-TTL', String(hit.ttlRemainingSec));
        res.set('Cache-Control', 'no-store');
        rawSuccess(res, hit.entry.body.toString('utf8'));
        return;
      }
      res.locals.cacheStatus = 'MISS';
    } else {
      res.locals.cacheStatus = 'BYPASS';
    }

    const fetchPlatforms = async () => {
      const release = deps.guards.acquire('lib');
      const started = performance.now();
      try {
        const raw = await deps.engine.platforms();
        deps.guards.recordSuccess('lib');
        return { raw, upstreamMs: Math.round(performance.now() - started) };
      } catch (err) {
        if (!(err instanceof ApiError) || err.status >= 500) deps.guards.recordFailure('lib');
        throw err;
      } finally {
        release();
      }
    };

    const { raw, upstreamMs } = cacheable
      ? (await deps.singleflight.run(cacheKey, fetchPlatforms)).value
      : await fetchPlatforms();

    res.locals.upstreamMs = upstreamMs;
    if (cacheable) {
      deps.cache.set(
        cacheKey,
        {
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: Buffer.from(raw, 'utf8'),
          service: 'lib',
          path: '/platform/list',
        },
        ttlSec,
      );
    }
    res.set('X-Cache', String(res.locals.cacheStatus));
    res.set('Cache-Control', 'no-store');
    rawSuccess(res, raw);
  });

  for (const entry of actions) {
    if (managed && !entry.proxy) continue;
    const handler: express.RequestHandler = async (req, res) => {
      res.locals.routeName = entry.path;
      const input = entry.method === 'POST' ? record(req.body) : record(req.query);
      const platform = canonicalPlatform(input.platform);
      if (!platform) throw new ApiError(400, 'input', 'Unknown platform');
      if (entry.action === 'song.lyric.qq' && platform !== 'qq') {
        throw new ApiError(400, 'input', 'QQ lyrics require qq platform');
      }
      res.locals.platform = platform;

      const { platform: _platform, credential: _credential, cookie: _cookie, ...params } = input;
      if (_credential !== undefined || _cookie !== undefined) {
        throw new ApiError(400, 'input', 'Use X-Music-Credential header');
      }
      for (const key of ['page', 'limit']) {
        if (typeof params[key] === 'string' && /^\d+$/.test(params[key] as string)) {
          params[key] = Number(params[key]);
        }
      }

      const caller = req.get('X-Music-Credential')?.trim() || req.get('Cookie')?.trim() || '';
      const usingManaged = Boolean(managed && !caller);
      const credential = caller || (managed ? managed.readRaw(platform, 'lib') : '');
      if (credential.length > 16384 || /[\r\n]/.test(credential)) {
        throw new ApiError(400, 'input', 'Invalid credential');
      }
      const scope: CredentialScope = caller ? 'caller' : usingManaged ? 'managed' : 'anonymous';

      res.set('Cache-Control', 'no-store');

      // lib 中 POST 仅用于传递完整 model.Song 做只读查询（song.url/song.lyric 等）
      const settings = deps.systemConfig.get();
      const tier = classifyCacheTier(entry.method, entry.path, scope, true);
      const ttlSec = resolveTtlSec(tier, settings);
      const cacheable = ttlSec > 0;
      const cacheKey = cacheable
        ? buildCacheKey({
            service: 'lib',
            scope,
            method: entry.method,
            path: `${entry.path}:${platform}`,
            query: '',
            bodyHash: hashStableBody(params),
          })
        : '';

      if (cacheable) {
        const hit = deps.cache.get(cacheKey);
        if (hit) {
          res.locals.cacheStatus = 'HIT';
          res.locals.upstreamMs = 0;
          res.set('X-Cache', 'HIT');
          res.set('X-Cache-TTL', String(hit.ttlRemainingSec));
          rawSuccess(res, hit.entry.body.toString('utf8'));
          return;
        }
        res.locals.cacheStatus = 'MISS';
      } else {
        res.locals.cacheStatus = 'BYPASS';
      }

      const executeInvoke = async () => {
        const release = deps.guards.acquire('lib');
        const started = performance.now();
        try {
          const result = await deps.engine.invokeWithCookies(
            platform,
            entry.action,
            params,
            credential,
            String(res.locals.reqId ?? res.getHeader('X-Request-Id') ?? ''),
            !managed,
          );
          deps.guards.recordSuccess('lib');
          return { ...result, upstreamMs: Math.round(performance.now() - started) };
        } catch (error) {
          if (!(error instanceof ApiError) || error.status >= 500) deps.guards.recordFailure('lib');
          throw error;
        } finally {
          release();
        }
      };

      let result: Awaited<ReturnType<typeof executeInvoke>>;
      try {
        result = cacheable
          ? (await deps.singleflight.run(cacheKey, executeInvoke)).value
          : await executeInvoke();
      } catch (error) {
        if (!managed && error instanceof ApiError && 'cookies' in error && Array.isArray(error.cookies)) {
          appendGoCookies(res, error.cookies.filter((v): v is string => typeof v === 'string'), mountPrefix);
        }
        throw error;
      }

      res.locals.upstreamMs = result.upstreamMs;
      const raw = result.raw;
      if (usingManaged && containsLeakedSecret(JSON.parse(raw), extractCredentialSecrets(credential))) {
        throw new ApiError(502, 'upstream', 'Unsafe managed response');
      }
      if (!managed) appendGoCookies(res, result.cookies, mountPrefix);

      if (cacheable) {
        const buf = Buffer.from(raw, 'utf8');
        if (isCacheablePayload('lib', 200, 'application/json', buf, tier === 'playUrl')) {
          deps.cache.set(
            cacheKey,
            {
              status: 200,
              contentType: 'application/json; charset=utf-8',
              body: buf,
              service: 'lib',
              path: entry.path,
            },
            ttlSec,
          );
        }
      }
      res.set('X-Cache', String(res.locals.cacheStatus));
      rawSuccess(res, raw);
    };
    if (entry.method === 'GET') router.get(entry.path, handler);
    else router.post(entry.path, handler);
  }
  return router;
}
