import { createHash } from 'node:crypto';
import { isKgPersonalYouthPath, isQqPublicRead } from "../policy";
import type { ServiceId } from '../../config/services';
import type { GatewayConfigData } from '../../services/system-config.service';

export type CredentialScope = 'anonymous' | 'managed' | 'caller';
export type CacheTier = 'static' | 'search' | 'playUrl' | 'default' | 'bypass';

const IGNORED_QUERY_KEYS = new Set(['timestamp', '_', 'realip', 't']);

const BYPASS_PATTERNS: RegExp[] = [
  /^\/login(?:\/|$)/i,
  /^\/logout(?:\/|$)/i,
  /^\/register(?:\/|$)/i,
  /^\/captcha(?:\/|$)/i,
  /^\/user(?:\/|$)/i,
  /^\/account(?:\/|$)/i,
  /^\/vip(?:\/|$)/i,
  /^\/sign(?:\/|$)/i,
  /^\/daily_signin(?:\/|$)/i,
  /^\/personal_fm(?:\/|$)/i,
  /^\/recommend(?:\/|$)/i,
  /^\/playlist\/user(?:\/|$)/i,
];

const PLAY_URL_PATTERNS: RegExp[] = [
  /^\/song\/url(?:\/|$)/i,
  /^\/mv\/url(?:\/|$)/i,
];

const STATIC_PATTERNS: RegExp[] = [
  /^\/platform\/list$/i,
  /^\/search\/(?:hot|default)(?:\/|$)/i,
  /^\/rank(?:\/|$)/i,
  /^\/ranking(?:\/|$)/i,
  /^\/toplist(?:\/|$)/i,
  /^\/top\/(?:playlist|album|song)(?:\/|$)/i,
  /^\/playlist\/(?:tags|catlist|hot|categories|recommended|category|highquality)(?:\/|$)/i,
  /^\/artist\/(?:detail|lists|list|album|albums)(?:\/|$)/i,
  /^\/album(?:\/detail|\/new|\/newest|\/songs|\/tracks|\/parse)?$/i,
  /^\/banner$/i,
  /^\/personalized(?:\/|$)/i,
  /^\/song\/(?:hot|quality)$/i,
];

const SEARCH_PATTERNS: RegExp[] = [
  /^\/search(?:\/|$)/i,
  /^\/cloudsearch(?:\/|$)/i,
  /^\/lyric(?:\/|$)/i,
  /^\/song\/(?:detail|search|parse|lyric)(?:\/|$)/i,
  /^\/playlist\/(?:detail|track|tracks|search|parse|similar)(?:\/|$)/i,
  /^\/album\/search$/i,
  /^\/comment(?:\/|$)/i,
  /^\/audio$/i,
  /^\/images(?:\/|$)/i,
  /^\/artists$/i,
  /^\/artist\/(?:songs|audios)$/i,
  /^\/(?:related|simi)\//i,
];

export function classifyCacheTier(method: string, path: string, scope: CredentialScope, allowPostRead = false, service?: ServiceId): CacheTier {
  if (isKgPersonalYouthPath(service, path)) return 'bypass';
  if (service === 'qq') {
    if (scope !== 'anonymous' || method.toUpperCase() !== 'GET' || !isQqPublicRead(path) || /\/url$/.test(path)) return 'bypass';
    return path.startsWith('/search/') ? 'search' : 'static';
  }
  // 携带调用方私有凭据一律强制旁路，绝不读/写缓存
  if (scope === 'caller') return 'bypass';
  const upper = method.toUpperCase();
  if (upper !== 'GET' && !(allowPostRead && upper === 'POST')) return 'bypass';
  if (BYPASS_PATTERNS.some((pattern) => pattern.test(path))) return 'bypass';
  if (PLAY_URL_PATTERNS.some((pattern) => pattern.test(path))) return 'playUrl';
  if (STATIC_PATTERNS.some((pattern) => pattern.test(path))) return 'static';
  if (SEARCH_PATTERNS.some((pattern) => pattern.test(path))) return 'search';
  return 'default';
}

export function resolveTtlSec(tier: CacheTier, settings: GatewayConfigData): number {
  if (!settings.cacheEnabled || tier === 'bypass') return 0;
  switch (tier) {
    case 'static': return settings.cacheStaticTtlSec;
    case 'search': return settings.cacheSearchTtlSec;
    case 'playUrl': return settings.cachePlayUrlTtlSec;
    case 'default': return settings.cacheDefaultTtlSec;
  }
}

export function normalizeQuery(search: string): string {
  if (!search || search === '?') return '';
  const params = new URLSearchParams(search);
  const pairs: Array<[string, string]> = [];
  for (const [key, value] of params.entries()) {
    if (IGNORED_QUERY_KEYS.has(key.toLowerCase())) continue;
    pairs.push([key, value]);
  }
  pairs.sort((a, b) => (a[0] === b[0] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])));
  return new URLSearchParams(pairs).toString();
}

export function buildCacheKey(params: {
  service: ServiceId;
  scope: CredentialScope;
  method: string;
  path: string;
  query: string;
  bodyHash?: string;
}): string {
  const canonical = normalizeQuery(params.query);
  const suffix = params.bodyHash ? `|${params.bodyHash}` : '';
  const hash = createHash('sha256').update(canonical + suffix).digest('hex').slice(0, 24);
  return `v1:${params.service}:${params.scope}:${params.method.toUpperCase()}:${params.path}:${hash}`;
}

export function hashStableBody(value: unknown): string {
  const canonical = stableStringify(value);
  return createHash('sha256').update(canonical).digest('hex').slice(0, 24);
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
  const entries = Object.entries(value as Record<string, unknown>)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => JSON.stringify(k) + ':' + stableStringify(v));
  return '{' + entries.join(',') + '}';
}

/**
 * 校验上游响应是否业务成功，避免将上游限流/异常的 HTTP 200 JSON 写入缓存。
 */
export function isCacheablePayload(
  service: ServiceId,
  status: number,
  contentType: string,
  body: Buffer,
  isPlayUrl = false,
): boolean {
  if (status < 200 || status >= 300 || body.byteLength === 0) return false;
  const isJson = /\b(?:application\/(?:[\w.+-]*\+)?json|text\/json)\b/i.test(contentType);
  if (!isJson) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.toString('utf8'));
  } catch {
    return false;
  }
  if (service === 'qq') {
    return Boolean(parsed && typeof parsed === 'object' && (parsed as { code?: unknown }).code === 0 && (parsed as { data?: unknown }).data != null && !isPlayUrl);
  }
  if (service === 'wy') {
    if (!parsed || typeof parsed !== 'object') return false;
    const obj = parsed as { code?: unknown; data?: unknown };
    if (obj.code !== 200) return false;
    if (isPlayUrl) {
      const list = Array.isArray(obj.data) ? obj.data : [];
      const first = list[0] as { url?: unknown } | undefined;
      return typeof first?.url === 'string' && /^https?:\/\//i.test(first.url);
    }
    return true;
  }
  if (service === 'kg' || service === 'kg-lite') {
    if (!parsed || typeof parsed !== 'object') return false;
    const obj = parsed as { status?: unknown; error_code?: unknown; errcode?: unknown; url?: unknown };
    if (obj.status === 0) return false;
    if (typeof obj.error_code === 'number' && obj.error_code > 0) return false;
    if (typeof obj.errcode === 'number' && obj.errcode > 0) return false;
    if (isPlayUrl) {
      const urls = Array.isArray(obj.url) ? obj.url : typeof obj.url === 'string' ? [obj.url] : [];
      return urls.some((u) => typeof u === 'string' && /^https?:\/\//i.test(u));
    }
    return true;
  }
  if (service === 'lib') {
    if (isPlayUrl) {
      return typeof parsed === 'string' && /^https?:\/\//i.test(parsed);
    }
    return parsed !== null && parsed !== undefined;
  }
  return true;
}
