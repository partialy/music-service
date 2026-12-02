/**
 * 将上游响应的 Set-Cookie Path 重写到对应网关路由前缀内，防止跨子服务污染。
 */
export function scopedCookie(cookie: string, prefix: string): string | undefined {
  const [pair, ...attrs] = cookie.split(';');
  if (!pair || !pair.includes('=')) return undefined;
  // __Host- Cookie 要求根路径，无法按子前缀隔离
  if (/^\s*__Host-/i.test(pair)) return undefined;
  const original = attrs.find((a) => /^\s*path\s*=/i.test(a))?.split('=').slice(1).join('=').trim() || '/';
  const suffix = original.startsWith('/') && !/[\\\r\n]/.test(original) && !original.split('/').includes('..')
    ? original
    : '/';
  const normalizedPrefix = prefix.replace(/\/+$/, '');
  return [
    pair.trim(),
    ...attrs.filter((a) => !/^\s*(domain|path)\s*=/i.test(a)).map((a) => a.trim()),
    'Path=' + normalizedPrefix + (suffix === '/' ? '/' : suffix),
  ].join('; ');
}
