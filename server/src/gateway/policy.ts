import type { ServiceId } from '../config/services';

/**
 * 无论直连还是托管模式都禁止暴露的上游内部危险工具路径。
 */
const BLOCKED_UPSTREAM_PATHS: Partial<Record<ServiceId, RegExp[]>> = {
  wy: [
    /^\/(?:api|eapi\/decrypt)(?:\/|$)/i,
  ],
};

/**
 * 托管凭据模式（/proxy/*）下禁止自动注入共享 Cookie 的敏感/写操作黑名单。
 * 命中时拒绝注入共享凭据，要求调用方携带个人 Cookie。
 */
const MANAGED_DENY_PATTERNS: RegExp[] = [
  /^\/login(?:\/|$)/i,
  /^\/logout(?:\/|$)/i,
  /^\/register(?:\/|$)/i,
  /^\/captcha(?:\/|$)/i,
  /^\/cellphone(?:\/|$)/i,
  /^\/user(?:\/|$)/i,
  /^\/account(?:\/|$)/i,
  /^\/vip(?:\/|$)/i,
  /^\/sign(?:\/|$)/i,
  /^\/daily_signin(?:\/|$)/i,
  /^\/yunbei(?:\/|$)/i,
  /^\/msg(?:\/|$)/i,
  /^\/follow(?:\/|$)/i,
  /^\/like(?:\/|$)/i,
  /^\/likelist(?:\/|$)/i,
  /^\/fm_trash(?:\/|$)/i,
  /^\/personal_fm(?:\/|$)/i,
  /^\/recommend(?:\/|$)/i,
  /^\/cloud(?:\/|$)/i,
  /^\/scrobble(?:\/|$)/i,
  /^\/playlist\/(?:create|delete|update|subscribe|tracks|name\/update|desc\/update|tags\/update|cover\/update|order\/update|privacy|video|track\/add|track\/delete|track\/all\/new)(?:\/|$)/i,
  /^\/song\/order\/update(?:\/|$)/i,
  /^\/artist\/sub(?:\/|$)/i,
  /^\/album\/sub(?:\/|$)/i,
  /^\/mv\/sub(?:\/|$)/i,
  /^\/video\/sub(?:\/|$)/i,
  /^\/dj\/sub(?:\/|$)/i,
  /^\/comment$/i,
  /^\/comment\/like(?:\/|$)/i,
  /^\/send(?:\/|$)/i,
  /^\/hug(?:\/|$)/i,
  /^\/batch(?:\/|$)/i,
  /^\/activate(?:\/|$)/i,
  /^\/nickname(?:\/|$)/i,
  /^\/avatar(?:\/|$)/i,
  /^\/rebind(?:\/|$)/i,
  /^\/setting(?:\/|$)/i,
];

/** Personal concept-edition account history and ranking routes must never use the shared pool. */
export function isKgPersonalYouthPath(service: ServiceId | undefined, path: string): boolean {
  return (service === 'kg' || service === 'kg-lite') &&
    /^\/(?:youth\/(?:listen|playhistory)(?:\/|$)|user\/batch\/union\/vipinfo\/v1(?:\/|$))/i.test(path);
}

export function isBlockedUpstreamPath(service: ServiceId, normalizedPath: string): boolean {
  const rules = BLOCKED_UPSTREAM_PATHS[service];
  if (!rules) return false;
  return rules.some((pattern) => pattern.test(normalizedPath));
}

export interface ManagedPolicyCheck {
  allowed: boolean;
  reason?: string;
}

/**
 * 判断某次 HTTP 转发请求是否允许注入服务器托管 Cookie。
 * 策略：只读方法（GET/HEAD）且不命中敏感/写操作黑名单即可放行；
 * 彻底取代 800 行静态路由/参数白名单，同时以 response-guard 与 Set-Cookie 剥离兜底。
 */
// QQ Python's REST paths differ from the legacy JS engines. Only documented public
// read routes may receive a managed credential; personal and unknown routes are denied.
const QQ_PUBLIC_READ = [
  /^\/search\/(?:complete|general_search|get_hotkey|quick_search|search_by_type)$/,
  /^\/song\/[A-Za-z0-9_-]+\/(?:detail|lyric|url)$/,
  /^\/album\/[A-Za-z0-9_-]+\/detail$/,
  /^\/songlist\/[A-Za-z0-9_-]+\/detail$/,
];

export function isQqPublicRead(path: string): boolean {
  return QQ_PUBLIC_READ.some(rule => rule.test(path));
}

export function evaluateManagedPolicy(method: string, normalizedPath: string, service?: ServiceId): ManagedPolicyCheck {
  const upper = method.toUpperCase();
  if (upper !== 'GET' && upper !== 'HEAD') {
    return { allowed: false, reason: '托管凭据仅允许只读 GET/HEAD 请求，写操作请使用个人 Cookie' };
  }
  if (service === "qq" && !isQqPublicRead(normalizedPath)) {
    return { allowed: false, reason: "QQ 托管凭据仅允许已确认的公开只读接口" };
  }
  if (isKgPersonalYouthPath(service, normalizedPath) || MANAGED_DENY_PATTERNS.some((pattern) => pattern.test(normalizedPath))) {
    return { allowed: false, reason: '该接口涉及账号或私人数据，请使用个人 Cookie' };
  }
  return { allowed: true };
}
