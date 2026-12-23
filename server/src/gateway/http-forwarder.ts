import http from 'node:http';
import https from 'node:https';
import { Transform } from 'node:stream';
import { pipeline as streamPipeline } from 'node:stream/promises';
import { brotliDecompressSync, gunzipSync, inflateSync } from 'node:zlib';
import type { Request, Response } from 'express';
import { ApiError } from '../api/types';
import type { AppConfig } from '../config/env';
import type { UpstreamServiceDef } from '../config/services';
import type { CredentialStore } from '../modules/platform-credentials/store';
import { cookieMap } from '../modules/music/types';
import { gatewayErrorCapture, type GatewayErrorCapture } from '../observability/error-detail';
import type { SystemConfigService } from '../services/system-config.service';
import type { MemoryLruCache } from './cache/memory-lru';
import { buildCacheKey, classifyCacheTier, isCacheablePayload, resolveTtlSec, type CredentialScope } from './cache/rules';
import type { Singleflight } from './cache/singleflight';
import { evaluateManagedPolicy, isBlockedUpstreamPath, isKgPersonalYouthPath } from './policy';
import type { ServiceGuardRegistry } from './resilience/circuit-breaker';
import { normalizeQqCredential } from './security/qq-credential';
import { scopedCookie } from './security/cookie-scope';
import { containsLeakedSecret, extractCredentialSecrets } from './security/response-guard';

const MAX_REQUEST_BYTES = 100 * 1024 * 1024;
const HOP_HEADERS = new Set([
  'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization',
  'te', 'trailer', 'transfer-encoding', 'upgrade',
]);

function excludedHeaders(headers: http.IncomingHttpHeaders): Set<string> {
  return new Set([
    ...HOP_HEADERS,
    ...String(headers.connection ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean),
  ]);
}

async function readRequestBody(req: Request, capture?: GatewayErrorCapture): Promise<Buffer> {
  const length = Number(req.headers['content-length'] || 0);
  if (length > MAX_REQUEST_BYTES) throw new ApiError(413, 'input', 'Request body too large');
  const parts: Buffer[] = [];
  let size = 0;
  for await (const value of req) {
    const chunk = Buffer.isBuffer(value) ? value : Buffer.from(value);
    size += chunk.length;
    capture?.requestBody.append(chunk);
    if (size > MAX_REQUEST_BYTES) throw new ApiError(413, 'input', 'Request body too large');
    parts.push(chunk);
  }
  capture?.finishRequestBody();
  return Buffer.concat(parts);
}

function decodeBody(body: Buffer, encoding: string, max: number): Buffer {
  const options = { maxOutputLength: max };
  if (encoding === 'gzip') return gunzipSync(body, options);
  if (encoding === 'deflate') return inflateSync(body, options);
  if (encoding === 'br') return brotliDecompressSync(body, options);
  if (!encoding || encoding === 'identity') return body;
  throw new ApiError(502, 'upstream', 'Unsupported upstream encoding');
}

function setResponseHeaders(
  res: Response,
  headers: http.IncomingHttpHeaders,
  jsonEnvelope: boolean,
  managed: boolean,
  mountPrefix: string,
  targetUrl: URL,
  suppressCookies: boolean,
): void {
  const omit = excludedHeaders(headers);
  for (const [key, value] of Object.entries(headers)) {
    if (
      value === undefined ||
      omit.has(key) ||
      key.startsWith('access-control-') ||
      key.startsWith('cross-origin-') ||
      key.startsWith('content-security-policy') ||
      [
        'content-length', 'set-cookie', 'location', 'server', 'x-powered-by',
        'cache-control', 'expires', 'etag', 'last-modified', 'vary',
        'x-frame-options', 'strict-transport-security', 'refresh', 'clear-site-data',
        'www-authenticate', 'alt-svc', 'link',
      ].includes(key) ||
      (jsonEnvelope && [
        'content-type', 'content-encoding', 'content-range',
        'content-disposition', 'accept-ranges', 'content-md5', 'digest',
      ].includes(key))
    ) {
      continue;
    }
    if (!managed) res.setHeader(key, value);
  }
  if (!managed) {
    const cookies = (headers['set-cookie'] ?? [])
      .map((c) => scopedCookie(c, mountPrefix))
      .filter((c): c is string => Boolean(c));
    if (!suppressCookies && cookies.length) res.setHeader('Set-Cookie', cookies);
    if (headers.location) {
      try {
        const dest = new URL(headers.location, targetUrl);
        if (dest.origin === targetUrl.origin) {
          res.setHeader('Location', mountPrefix + dest.pathname + dest.search + dest.hash);
        } else if (['http:', 'https:'].includes(dest.protocol)) {
          res.setHeader('Location', dest.href);
        }
      } catch { /* ignore invalid location */ }
    }
  }
  res.set('Cache-Control', 'no-store');
}

interface BufferedUpstreamResult {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: Buffer;
  upstreamMs: number;
}

function fetchBufferedUpstream(
  url: URL,
  method: string,
  headers: http.OutgoingHttpHeaders,
  body: Buffer,
  timeoutMs: number,
  maxBytes: number,
): Promise<BufferedUpstreamResult> {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const transport = url.protocol === 'https:' ? https : http;
    const request = transport.request(url, { method, headers, signal }, (response) => {
      let size = 0;
      const parts: Buffer[] = [];
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > maxBytes) {
          response.destroy();
          reject(new ApiError(502, 'upstream', 'Upstream response too large'));
        } else {
          parts.push(chunk);
        }
      });
      response.on('error', (err) =>
        reject(signal.aborted ? new ApiError(504, 'timeout', 'Music engine request timed out') : err),
      );
      response.on('aborted', () =>
        reject(signal.aborted ? new ApiError(504, 'timeout', 'Music engine request timed out') : new Error('upstream aborted')),
      );
      response.on('end', () => {
        resolve({
          status: response.statusCode ?? 502,
          headers: response.headers,
          body: Buffer.concat(parts),
          upstreamMs: Math.round(performance.now() - started),
        });
      });
    });
    request.on('error', (err) =>
      reject(signal.aborted ? new ApiError(504, 'timeout', 'Music engine request timed out') : err),
    );
    request.end(body.length ? body : undefined);
  });
}

/**
 * 真正流式透传（用于直连、无包壳、旁路缓存的请求），避免 32MB 内存缓冲。
 */
async function streamDirectUpstream(
  url: URL,
  req: Request,
  res: Response,
  headers: http.OutgoingHttpHeaders,
  timeoutMs: number,
  mountPrefix: string,
): Promise<{ status: number; upstreamMs: number }> {
  const started = performance.now();
  return new Promise((resolve, reject) => {
    const signal = AbortSignal.timeout(timeoutMs);
    const transport = url.protocol === 'https:' ? https : http;
    const upstreamReq = transport.request(url, { method: req.method, headers, signal }, (upstreamRes) => {
      const status = upstreamRes.statusCode ?? 502;
      const upstreamMs = Math.round(performance.now() - started);
      setResponseHeaders(res, upstreamRes.headers, false, false, mountPrefix, url, false);
      res.set('X-Cache', 'BYPASS');
      res.status(status);
      if (req.method === 'HEAD' || status === 204 || status === 304 || status === 205) {
        upstreamRes.resume();
        res.end();
        resolve({ status, upstreamMs });
        return;
      }
      void streamPipeline(upstreamRes, res)
        .then(() => resolve({ status, upstreamMs }))
        .catch((err) => {
          if (res.headersSent) resolve({ status, upstreamMs });
          else reject(signal.aborted ? new ApiError(504, 'timeout', 'Music engine request timed out') : err);
        });
    });
    upstreamReq.on('error', (err) => {
      reject(signal.aborted ? new ApiError(504, 'timeout', 'Music engine request timed out') : err);
    });
    req.on('aborted', () => upstreamReq.destroy());
    if (req.method === 'GET' || req.method === 'HEAD') {
      upstreamReq.end();
    } else {
      const capture = gatewayErrorCapture(res);
      const requestStream = capture ? streamPipeline(req, new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          capture.requestBody.append(chunk);
          callback(null, chunk);
        },
        flush(callback) {
          capture.finishRequestBody();
          callback();
        },
      }), upstreamReq) : streamPipeline(req, upstreamReq);
      void requestStream.catch((err) => {
        upstreamReq.destroy();
        reject(err);
      });
    }
  });
}

export interface HttpForwarderDeps {
  config: AppConfig;
  systemConfig: SystemConfigService;
  cache: MemoryLruCache;
  singleflight: Singleflight;
  guards: ServiceGuardRegistry;
  credentials: CredentialStore;
}

export interface ForwardOptions {
  service: UpstreamServiceDef;
  mountPrefix: string;
  wrapEnvelope: boolean;
  streamDirect: boolean;
  proxyMode: boolean;
}

export async function forwardHttpRequest(req: Request, res: Response, deps: HttpForwarderDeps, opts: ForwardOptions): Promise<void> {
  const { service, mountPrefix, wrapEnvelope, streamDirect, proxyMode } = opts;
  const capture = gatewayErrorCapture(res);
  const queryIndex = req.url.indexOf('?');
  const rawPath = queryIndex < 0 ? req.url : req.url.slice(0, queryIndex);
  let query = queryIndex < 0 ? '' : req.url.slice(queryIndex);
  let qqCacheBypass = false;
  if (service.id === 'qq') {
    const parts = query.slice(1).split('&');
    const markers = parts.filter(part => {
      const key = new URLSearchParams(part).keys().next().value;
      return key === 'timestamp' || key === 'T' || key === 't';
    });
    qqCacheBypass = req.get('X-ApiCache-Bypass')?.trim() === '1' || markers.length > 0;
    if (markers.length) {
      const remaining = parts.filter(part => !markers.includes(part)).join('&');
      query = remaining ? '?' + remaining : '';
    }
  }

  let route: string;
  try {
    route = decodeURIComponent(rawPath);
  } catch {
    throw new ApiError(400, 'input', 'Invalid path');
  }
  if (
    !route.startsWith('/') ||
    route.startsWith('//') ||
    /[\\%\x00-\x20\x7f?#]/.test(route) ||
    route.split('/').some((seg) => seg === '.' || seg === '..')
  ) {
    throw new ApiError(400, 'input', 'Invalid upstream path');
  }
  if (isBlockedUpstreamPath(service.id, route)) {
    throw new ApiError(403, 'input', 'Internal upstream utility is not exposed');
  }
  if (['CONNECT', 'TRACE'].includes(req.method)) {
    throw new ApiError(405, 'input', 'Unsupported method');
  }

  res.locals.routeName = route;
  res.locals.platform = service.defaultPlatform ?? service.id;

  const target = new URL(service.baseUrl);
  target.pathname = target.pathname.replace(/\/$/, '') + rawPath;
  target.search = query;

  const headers: http.OutgoingHttpHeaders = {};
  const skip = excludedHeaders(req.headers);
  for (const [key, value] of Object.entries(req.headers)) {
    if (
      value === undefined ||
      skip.has(key) ||
      ['host', 'content-length', 'expect', 'x-music-credential', 'x-music-admin-token', 'forwarded'].includes(key) ||
      key.startsWith('x-forwarded-')
    ) {
      continue;
    }
    headers[key] = value;
  }

  const reqId = String(res.locals.reqId ?? '');
  if (reqId) headers['x-request-id'] = reqId;

  const customCredential = req.get('X-Music-Credential')?.trim();
  const hasCallerHeader = Boolean(customCredential || req.get('Cookie')?.trim() || req.get('Authorization')?.trim());
  if (customCredential) headers.cookie = customCredential;

  const params = new URLSearchParams(query);
  const hasCallerQuery = [...params.keys()].some((k) => k === 'cookie' || k.startsWith('cookie['));
  if (service.id === 'qq' && [...params.keys()].some(k => /^(?:cookie(?:\[|$)|musicid$|musickey$|qm_keyst$|qqmusic_key$|refresh_key$|access_token$|refresh_token$)/i.test(k))) {
    throw new ApiError(400, 'input', 'QQ 登录凭据请通过 Cookie 或 X-Music-Credential 请求头传递');
  }
  if (isKgPersonalYouthPath(service.id, route)) {
    // New personal endpoints use explicitly supplied account credentials, not anonymous/managed requests.
    const personal = cookieMap(String(headers.cookie ?? ''));
    res.set('Cache-Control', 'private, no-store');
    if (!/^\d+$/.test(personal.userid ?? '') || !personal.token) {
      throw new ApiError(403, 'input', '该接口需要本人 KG/KG Lite Cookie 请求头');
    }
  }
  let credentialScope: CredentialScope = hasCallerHeader || hasCallerQuery ? 'caller' : 'anonymous';
  let managedCookie = '';

  if (proxyMode && credentialScope === 'anonymous') {
    const policy = evaluateManagedPolicy(req.method, route, service.id);
    if (!policy.allowed) {
      throw new ApiError(403, 'input', policy.reason ?? '请使用个人 Cookie 调用此接口');
    }
    const platform = service.defaultPlatform ?? service.id;
    const adapter = service.credentialAdapter ?? service.id;
    managedCookie = deps.credentials.readRaw(platform, adapter, true);
    headers.cookie = managedCookie;
    credentialScope = 'managed';
  }

  if (service.id === 'qq') {
    const required = Boolean(customCredential) || credentialScope === 'managed' ||
      /^\/login\/(?:check_expired|refresh_credential)$/.test(route) || route === '/user/get_vip_info';
    const normalized = normalizeQqCredential(String(headers.cookie ?? ''), required);
    if (normalized) headers.cookie = normalized;
    else delete headers.cookie;
    // QQ's upstream only consumes Cookie; never forward a gateway bearer token.
    delete headers.authorization;
  }

  const managed = credentialScope === 'managed';
  const settings = deps.systemConfig.get();
  const tier = classifyCacheTier(req.method, route, credentialScope, false, service.id);
  const ttlSec = resolveTtlSec(tier, settings);
  const cacheable = !qqCacheBypass && ttlSec > 0 && req.method === 'GET';
  const cacheKey = cacheable
    ? buildCacheKey({ service: service.id, scope: credentialScope, method: req.method, path: route, query })
    : '';

  // 1. 尝试命中内存缓存（透传模式与 /api/v1 套壳模式共享同一份原始上游字节）
  if (cacheable) {
    const hit = deps.cache.get(cacheKey);
    if (hit) {
      res.locals.cacheStatus = 'HIT';
      res.locals.upstreamMs = 0;
      res.locals.outcome = hit.entry.status < 400 ? 'success' : 'upstream';
      res.set('X-Cache', 'HIT');
      res.set('X-Cache-TTL', String(hit.ttlRemainingSec));
      res.set('Cache-Control', 'no-store');
      if (wrapEnvelope) {
        const raw = hit.entry.body.toString('utf8');
        const success = hit.entry.status < 400;
        res
          .status(hit.entry.status)
          .type('application/json')
          .send(`{"code":${success ? 0 : -1},"msg":"${success ? 'OK' : 'Upstream request failed'}","data":${raw},"success":${success}}`);
        return;
      }
      res.status(hit.entry.status).set('Content-Type', hit.entry.contentType).end(hit.entry.body);
      return;
    }
    res.locals.cacheStatus = 'MISS';
  } else {
    res.locals.cacheStatus = 'BYPASS';
  }

  // 2. 纯透传 + 直连 + 不缓存 -> 零拷贝流式转发
  if (streamDirect && !wrapEnvelope && !managed && !cacheable && !proxyMode) {
    const release = deps.guards.acquire(service.id);
    try {
      const { status, upstreamMs } = await streamDirectUpstream(target, req, res, headers, service.timeoutMs, mountPrefix);
      res.locals.upstreamMs = upstreamMs;
      res.locals.outcome = status < 400 ? 'success' : 'upstream';
      if (status >= 500) deps.guards.recordFailure(service.id);
      else deps.guards.recordSuccess(service.id);
      return;
    } catch (error) {
      deps.guards.recordFailure(service.id);
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'server', 'Music engine is not connected');
    } finally {
      release();
    }
  }

  // 3. 缓冲模式（支持缓存写入、Singleflight 并发折叠、托管凭据扫描、/api/v1 JSON 包壳）
  const body = req.method === 'GET' || req.method === 'HEAD' ? Buffer.alloc(0) : await readRequestBody(req, capture);
  headers['accept-encoding'] = 'identity';
  if (body.length > 0 || req.headers['content-length'] !== undefined) {
    headers['content-length'] = String(body.length);
  }

  const executeUpstream = async (): Promise<BufferedUpstreamResult> => {
    const release = deps.guards.acquire(service.id);
    try {
      const result = await fetchBufferedUpstream(
        target,
        req.method,
        headers,
        body,
        service.timeoutMs,
        deps.config.musicGoMaxResponseBytes,
      );
      if (result.status >= 500) deps.guards.recordFailure(service.id);
      else deps.guards.recordSuccess(service.id);
      return result;
    } catch (error) {
      deps.guards.recordFailure(service.id);
      if (error instanceof ApiError) throw error;
      throw new ApiError(503, 'server', 'Music engine is not connected');
    } finally {
      release();
    }
  };

  const upstreamResult = cacheable
    ? (await deps.singleflight.run(cacheKey, executeUpstream)).value
    : await executeUpstream();

  res.locals.upstreamMs = upstreamResult.upstreamMs;
  const { status } = upstreamResult;
  if (status >= 400) capture?.recordUpstream(target, status, upstreamResult.headers, upstreamResult.body);
  const contentType = String(upstreamResult.headers['content-type'] ?? 'application/octet-stream');
  const isJson = /\b(?:application\/(?:[\w.+-]*\+)?json|text\/json)\b/i.test(contentType);
  res.locals.outcome = status < 400 ? 'success' : 'upstream';

  if (req.method === 'HEAD' || status === 204 || status === 304 || status === 205) {
    setResponseHeaders(res, upstreamResult.headers, false, managed, mountPrefix, target, proxyMode);
    res.set('X-Cache', String(res.locals.cacheStatus));
    res.status(status).end();
    return;
  }

  if (isJson) {
    let rawBuffer: Buffer;
    let rawText: string;
    let parsed: unknown;
    try {
      rawBuffer = decodeBody(
        upstreamResult.body,
        String(upstreamResult.headers['content-encoding'] ?? ''),
        deps.config.musicGoMaxResponseBytes,
      );
      rawText = new TextDecoder('utf-8', { fatal: true }).decode(rawBuffer);
      parsed = JSON.parse(rawText);
    } catch {
      throw new ApiError(502, 'upstream', 'Invalid upstream JSON response');
    }
    if (managed && containsLeakedSecret(parsed, [...extractCredentialSecrets(managedCookie), ...extractCredentialSecrets(String(headers.cookie ?? ''))])) {
      throw new ApiError(502, 'upstream', 'Unsafe managed response');
    }

    if (cacheable && isCacheablePayload(service.id, status, contentType, rawBuffer, tier === 'playUrl')) {
      deps.cache.set(
        cacheKey,
        { status, contentType, body: rawBuffer, service: service.id, path: route },
        ttlSec,
      );
    }

    setResponseHeaders(res, upstreamResult.headers, wrapEnvelope, managed, mountPrefix, target, proxyMode);
    res.set('X-Cache', String(res.locals.cacheStatus));
    if (wrapEnvelope) {
      const success = status < 400;
      res
        .status(status)
        .type('application/json')
        .send(`{"code":${success ? 0 : -1},"msg":"${success ? 'OK' : 'Upstream request failed'}","data":${rawText},"success":${success}}`);
      return;
    }
    res.removeHeader('Content-Encoding');
    res.status(status).set('Content-Type', contentType).end(rawBuffer);
    return;
  }

  if (managed) throw new ApiError(502, 'upstream', 'Managed response must be JSON');
  setResponseHeaders(res, upstreamResult.headers, false, false, mountPrefix, target, proxyMode);
  res.set('X-Cache', 'BYPASS');
  res.set('Content-Security-Policy', "default-src 'none'; sandbox; frame-ancestors 'none'");
  res.set('X-Content-Type-Options', 'nosniff');
  res.status(status).end(upstreamResult.body);
}

/**
 * 复用统一 HTTP 客户端测试 JS 子服务凭据连通性（取代独立 KgClient / WyClient）。
 */
export async function testHttpServiceCredential(
  service: UpstreamServiceDef,
  credential: string,
  maxResponseBytes: number,
): Promise<void> {
  if (!service.testPath) {
    throw new ApiError(400, 'input', `Service ${service.id} does not define a test path`);
  }
  const url = new URL(service.baseUrl);
  url.pathname = url.pathname.replace(/\/$/, '') + service.testPath;
  if (service.testQuery) {
    url.search = new URLSearchParams(service.testQuery).toString();
  }
  const normalizedCookie = service.id === 'qq' ? normalizeQqCredential(credential, true) : Object.entries(cookieMap(credential)).map(([k, v]) => `${k}=${v}`).join('; ');
  if (credential && !normalizedCookie) {
    throw new ApiError(400, 'input', `Invalid ${service.id.toUpperCase()} Cookie`);
  }
  const headers: http.OutgoingHttpHeaders = {
    accept: 'application/json',
    'accept-encoding': 'identity',
    ...(normalizedCookie ? { cookie: normalizedCookie } : {}),
  };
  const result = await fetchBufferedUpstream(url, 'GET', headers, Buffer.alloc(0), service.timeoutMs, maxResponseBytes);
  if (result.status >= 400) {
    throw new ApiError(502, 'upstream', `${service.id.toUpperCase()} upstream request failed`);
  }
  let parsed: Record<string, unknown>;
  try {
    const raw = new TextDecoder('utf-8', { fatal: true }).decode(result.body);
    parsed = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    throw new ApiError(502, 'upstream', `Invalid ${service.id.toUpperCase()} JSON response`);
  }
  if (containsLeakedSecret(parsed, extractCredentialSecrets(normalizedCookie))) {
    throw new ApiError(502, 'upstream', `Unsafe ${service.id.toUpperCase()} response`);
  }
  if (service.id === 'qq') {
    // Patched QQ upstream returns an explicit expiry flag. Legacy or malformed
    // responses are unknown, not evidence that the account is expired.
    const expiry = parsed?.data as { expired?: unknown } | null | undefined;
    if (result.status !== 200 || parsed?.code !== 0 || typeof expiry?.expired !== 'boolean') {
      throw new ApiError(502, 'upstream', 'QQ 登录状态暂无法确认，请检查子服务版本');
    }
    if (expiry.expired) {
      throw new ApiError(400, 'credentials', 'QQ 登录凭据已过期，请重新登录');
    }
    const vipUrl = new URL(service.baseUrl);
    vipUrl.pathname = vipUrl.pathname.replace(/\/$/, '') + '/user/get_vip_info';
    const vip = await fetchBufferedUpstream(vipUrl, 'GET', headers, Buffer.alloc(0), service.timeoutMs, maxResponseBytes);
    let body: { code?: unknown; data?: unknown };
    try { body = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(vip.body)); }
    catch { throw new ApiError(502, 'upstream', 'QQ 会员响应无效'); }
    if (vip.status !== 200 || body?.code !== 0 || !body.data || typeof body.data !== 'object') {
      throw new ApiError(502, 'upstream', 'QQ 会员状态暂无法确认');
    }
    return;
  }
  if (service.id === 'wy' && parsed?.code !== 200) {
    throw new ApiError(502, 'upstream', 'WY search failed');
  }
  if ((service.id === 'kg' || service.id === 'kg-lite') && (parsed?.status === 0 || Number(parsed?.error_code) > 0)) {
    throw new ApiError(502, 'upstream', 'KG search failed');
  }
}
