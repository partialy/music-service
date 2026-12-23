import type { Request, Response } from 'express';
import { ApiError, respond } from '../api/types';
import type { UpstreamServiceDef } from '../config/services';
import { validateCookie } from '../modules/platform-credentials/validate-cookie';
import { cookieMap, record } from '../modules/music/types';
import { queryFavoriteSongs, querySongQualities, type NativeSource, type NativeRead } from '../modules/music/song-metadata';
import { normalizeQqCredential } from './security/qq-credential';
import { containsLeakedSecret, extractCredentialSecrets } from './security/response-guard';
import type { ServiceGuardRegistry } from './resilience/circuit-breaker';
import { gatewayErrorCapture, type GatewayErrorCapture } from '../observability/error-detail';
import { createHash } from 'node:crypto';
import type { MemoryLruCache } from './cache/memory-lru';
import type { Singleflight } from './cache/singleflight';

function queryText(value: unknown, name: string, required = true): string {
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || !value.trim()) throw ApiError.validation(name + ' 参数无效');
  return value.trim();
}
function integer(value: unknown, fallback: number, max: number, min = 0) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value) || Number(value) > max || Number(value) < min) throw ApiError.validation('分页参数无效');
  return Number(value);
}
function readCookie(req: Request, source: NativeSource, required: boolean) {
  const raw = req.get('X-Music-Credential')?.trim() || req.get('cookie') || '';
  if (!raw) {
    if (required) throw new ApiError(401,'credentials','需要本人音源账号凭据');
    return '';
  }
  const checked = validateCookie(raw, source);
  if (!checked.ok) throw ApiError.validation('音源账号凭据格式无效');
  const value = source === 'qq' ? normalizeQqCredential(checked.value, required) : checked.value;
  if (required && (source === 'kg' || source === 'kg-lite')) {
    const map = cookieMap(value);
    if (!/^\d+$/.test(map.userid ?? '') || !map.token) throw new ApiError(401,'credentials','需要本人音源账号凭据');
  }
  if (required && source === 'wy' && !cookieMap(value).MUSIC_U) throw new ApiError(401,'credentials','需要本人音源账号凭据');
  return value;
}
function makeRead(service: UpstreamServiceDef, guards: ServiceGuardRegistry, cookie: string, capture?: GatewayErrorCapture): NativeRead {
  return async (path, query = {}) => {
    const base = new URL(service.baseUrl);
    if (!base.pathname.endsWith('/')) base.pathname += '/';
    const target = new URL(path.replace(/^\//,''), base);
    if (target.origin !== base.origin) throw new ApiError(502,'upstream','音源地址异常');
    for (const [k,v] of Object.entries(query)) target.searchParams.set(k,v);
    const release = guards.acquire(service.id);
    try {
      const response = await fetch(target, { method:'GET', redirect:'error', signal:AbortSignal.timeout(service.timeoutMs),
        headers: { accept:'application/json', ...(cookie ? { cookie } : {}) } });
      if (!response.ok) {
        if (response.status >= 500) guards.recordFailure(service.id);
        if (capture) await capture.recordNativeFailure(target, response);
        else await response.body?.cancel();
        throw new ApiError(response.status === 401 || response.status === 403 ? response.status : 502, 'upstream','音源请求失败');
      }
      const reader = response.body?.getReader();
      if (!reader) throw new ApiError(502,'upstream','音源返回空响应');
      let size = 0; const chunks: Uint8Array[] = [];
      try {
        for (;;) {
          const {value,done} = await reader.read();
          if (done) break;
          size += value.byteLength;
          if (size > 8 * 1024 * 1024) throw new ApiError(502,'upstream','音源响应过大');
          chunks.push(value);
        }
      } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      const body = Buffer.concat(chunks);
      const root = record(JSON.parse(body.toString('utf8'), (_key, value: unknown, context?: {source?:string}) => {
        // Native account/song identifiers may exceed Number.MAX_SAFE_INTEGER.
        if (typeof value === 'number' && Number.isInteger(value) && !Number.isSafeInteger(value) && /^-?[0-9]+$/.test(context?.source ?? '')) return context!.source;
        return value;
      }));
      if (service.id === 'qq' ? root.code !== 0 || root.success === false :
          service.id === 'wy' ? root.code !== 200 :
          Number(root.status) !== 1 || Number(root.error_code ?? 0) !== 0) {
        capture?.recordUpstream(target, response.status, Object.fromEntries(response.headers), body);
        throw new ApiError(502,'upstream','音源业务请求失败');
      }
      guards.recordSuccess(service.id);
      return root;
    } catch (e) {
      if (e instanceof ApiError) throw e;
      guards.recordFailure(service.id);
      throw new ApiError(502,'upstream','音源连接失败或响应无效');
    } finally { release(); }
  };
}
type CacheValue = Awaited<ReturnType<typeof querySongQualities>>;
async function publicQuality(
  key: string, source: NativeSource, cache: MemoryLruCache, singleflight: Singleflight,
  load: () => Promise<CacheValue>, res: Response,
): Promise<CacheValue> {
  const hit = cache.get(key);
  if (hit) {
    res.locals.cacheStatus = 'HIT';
    if (hit.entry.status !== 200) throw new ApiError(502,'upstream','音质查询暂时失败，请稍后重试');
    return JSON.parse(hit.entry.body.toString('utf8')) as CacheValue;
  }
  const result = await singleflight.run(key, async () => {
    try {
      const data = await load();
      cache.set(key, {status:200,contentType:'application/json',body:Buffer.from(JSON.stringify(data)),service:source,path:'/song/quality'}, 86400);
      return data;
    } catch (error) {
      cache.set(key, {status:502,contentType:'application/json',body:Buffer.from('null'),service:source,path:'/song/quality'}, 30);
      throw error;
    }
  });
  return result.value;
}
export async function handleSongMetadata(req: Request, res: Response, service: UpstreamServiceDef, guards: ServiceGuardRegistry, cache: MemoryLruCache, singleflight: Singleflight, cacheEnabled: boolean) {
  if (service.id === 'lib') throw ApiError.notFound();
  const source: NativeSource = service.id;
  const favorite = req.path === '/user/favorite/songs';
  res.set('Cache-Control','private, no-store');
  const cookie = readCookie(req,source,favorite);
  const read = makeRead(service,guards,cookie,gatewayErrorCapture(res));
  let result: unknown;
  if (favorite) {
    const offset = integer(req.query.offset,0,100000);
    const limit = integer(req.query.limit,50,100,1);
    result = await queryFavoriteSongs(source,offset,limit,read,cookieMap(cookie).musicid);
  } else {
    const raw = queryText(source === 'kg' || source === 'kg-lite' ? req.query.hash :
      source === 'wy' ? req.query.id ?? req.query.ids : req.query.mid ?? req.query.id ?? req.query.ids, '歌曲标识');
    const ids = raw.split(',').map(v => v.trim());
    const pattern = source === 'kg' || source === 'kg-lite' ? /^[a-f0-9]{32}$/i : source === 'wy' ? /^\d{1,20}$/ : /^[A-Za-z0-9]{1,32}$/;
    if (ids.length > 50 || ids.some(id => !pattern.test(id))) throw ApiError.validation('歌曲标识无效或批量超过50首');
    const extra: Record<string,string> = {};
    if(source === 'kg' || source === 'kg-lite') for (const name of ['album_id','album_audio_id']) {
      const value = queryText(req.query[name],name,false);
      if (value) {
        if(!/^[0-9,]+$/.test(value) || value.split(',').length !== ids.length) throw ApiError.validation(name + ' 数量或格式无效');
        extra[name] = value;
      }
    }
    const load = async () => {
      const data = await querySongQualities(source,ids,read,extra);
      if (containsLeakedSecret(data,extractCredentialSecrets(cookie))) throw new ApiError(502,'upstream','音源响应包含敏感字段');
      return data;
    };
    // Only anonymous metadata; never store a personal credential or its entitlement response.
    const key = 'song-metadata:' + createHash('sha256').update(JSON.stringify([source,service.baseUrl,ids,extra])).digest('hex');
    const qqCacheBypass = source === 'qq' && (req.get('X-ApiCache-Bypass')?.trim() === '1' ||
      Object.hasOwn(req.query, 'timestamp') || Object.hasOwn(req.query, 'T') || Object.hasOwn(req.query, 't'));
    const data = qqCacheBypass || cookie || !cacheEnabled || req.get('cache-control')?.includes('no-cache') ? await load() : await publicQuality(key,source,cache,singleflight,load,res);
    result = ids.length === 1 ? data[0] : {list:data};
  }
  if (containsLeakedSecret(result,extractCredentialSecrets(cookie))) throw new ApiError(502,'upstream','音源响应包含敏感字段');
  respond(res,200,'success','OK',result);
}
