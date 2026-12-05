// Keep this pure validator identical in Admin and Server; smoke test checks parity.
export type CookieValidation = { ok: true; value: string } | { ok: false; message: string };

const MAX_LENGTH = 16384;
const keyPattern = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const cookieOctets = /^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*$/;
const setCookieAttributes = new Set(['path', 'domain', 'expires', 'max-age', 'secure', 'httponly', 'samesite', 'partitioned', 'priority']);
const invalid = (message: string): CookieValidation => ({ ok: false, message });

export function validateCookie(input: unknown, target = ''): CookieValidation {
  if (typeof input !== 'string' || !input.trim()) return invalid('请输入 Cookie');
  if (input.length > MAX_LENGTH) return invalid('Cookie 长度不能超过 16384 个字符');
  if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(input)) return invalid('Cookie 不能包含换行、Tab 或其他控制字符');
  const raw = input.trim();
  if (/^(?:set-cookie|cookie)\s*:/i.test(raw)) return invalid('请仅粘贴 Cookie 请求头的值，不要包含 Cookie: 或 Set-Cookie:');
  const spotify = target === 'lib-spotify';
  if (spotify && raw.startsWith('{')) {
    try {
      const config: unknown = JSON.parse(raw);
      if (!config || typeof config !== 'object' || Array.isArray(config)) return invalid('Spotify 配置必须是 JSON 对象');
      const entries = Object.entries(config);
      if (!entries.length || entries.some(([k, v]) => !keyPattern.test(k) || typeof v !== 'string' || /[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(v))) {
        return invalid('Spotify JSON 配置须为非空对象，键合法且值为无控制字符的字符串');
      }
      // JSON.parse drops duplicate keys. Inspect the original string tokens too.
      const tokens = raw.match(/"(?:\\.|[^"\\])*"|[{}:,]/g) ?? [];
      const seen = new Set<string>();
      for (let i = 0; i < tokens.length - 1; i++) {
        if (tokens[i]?.startsWith('"') && tokens[i + 1] === ':') {
          const key = String(JSON.parse(tokens[i]!)).toLowerCase().replace(/-/g, '_');
          if (seen.has(key)) return invalid('Spotify JSON 配置存在重复键名');
          seen.add(key);
        }
      }
      return { ok: true, value: raw };
    } catch { return invalid('Spotify JSON 配置格式错误'); }
  }
  // Apple SDK also accepts a bare opaque media-user-token.
  if (target === 'lib-apple' && /^[A-Za-z0-9._~+/-]{32,}={0,2}$/.test(raw)) return { ok: true, value: raw };

  if (/[；＝]/.test(raw)) return invalid('请使用英文分号 ; 和等号 =，不要使用全角符号');
  const pairs = raw.split(spotify ? /[;&]/ : ';');
  if (pairs[pairs.length - 1]?.trim() === '') pairs.pop(); // allow exactly one trailing separator
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (let i = 0; i < pairs.length; i++) {
    const part = pairs[i]!.trim();
    const label = '第 ' + (i + 1) + ' 项';
    if (!part) return invalid(label + '为空，请检查连续分号或多余分隔符');
    if (setCookieAttributes.has(part.toLowerCase())) return invalid(label + '是 Set-Cookie 属性，请复制请求 Cookie 而非响应 Set-Cookie');
    const eq = part.indexOf('=');
    if (eq < 0) return invalid(label + '缺少等号，请使用 key=value 格式');
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!key) return invalid(label + '的键名为空');
    if (!keyPattern.test(key)) return invalid(label + '的键名包含非法字符');
    if (setCookieAttributes.has(key.toLowerCase())) return invalid(label + '是 Set-Cookie 属性，请复制请求 Cookie 而非响应 Set-Cookie');
    const unique = spotify ? key.toLowerCase().replace(/-/g, '_') : key;
    if (seen.has(unique)) return invalid(label + '存在重复键名，请保留一个值');
    seen.add(unique);
    const content = value.startsWith('"') && value.endsWith('"') && value.length >= 2 ? value.slice(1, -1) : value;
    if (!cookieOctets.test(content)) return invalid(label + '的值包含非法字符（如空格、逗号、反斜杠或不成对引号），请检查是否缺少分号或复制错误');
    normalized.push(key + '=' + value);
  }
  if (!normalized.length) return invalid('请输入至少一组 key=value');
  if (target === 'qq') {
    const entries = new Map(normalized.map(pair => {
      const eq = pair.indexOf('=');
      return [pair.slice(0, eq), pair.slice(eq + 1)] as const;
    }));
    const val = (key: string) => entries.get(key) ?? '';
    const type = val('login_type');
    const rawId = type === '2' ? val('wxuin') : val('uin') || (!type ? val('wxuin') : '');
    const strip = (id: string) => id.replace(/^o/i, '').replace(/^0+/, '');
    const id = strip(val('musicid') || rawId);
    const key = val('musickey') || val('qm_keyst') || val('qqmusic_key');
    if (!/^\d{1,30}$/.test(id) || !key || Boolean(val('musicid')) !== Boolean(val('musickey'))) {
      return invalid('QQ Cookie 缺少有效的账号 ID 或登录密钥');
    }
    if ((rawId && val('musicid') && strip(rawId) !== id) ||
        (val('str_musicid') && strip(val('str_musicid')) !== id) ||
        (val('musickey') && (val('qm_keyst') || val('qqmusic_key')) && val('musickey') !== (val('qm_keyst') || val('qqmusic_key')))) {
      return invalid('QQ Cookie 包含不一致的账号或登录密钥');
    }
  }
  return { ok: true, value: normalized.join('; ') };
}
