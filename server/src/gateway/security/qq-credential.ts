import { ApiError } from '../../api/types';
import { validateCookie } from '../../modules/platform-credentials/validate-cookie';

const identityKeys = ['uin', 'wxuin', 'musicid', 'str_musicid', 'qm_keyst', 'qqmusic_key', 'musickey', 'login_type'];
const optionalFields: ReadonlyArray<readonly [string, string]> = [
  ['openid', 'psrf_qqopenid'], ['unionid', 'psrf_qqunionid'],
  ['access_token', 'psrf_qqaccess_token'], ['refresh_token', 'psrf_qqrefresh_token'],
  ['expired_at', 'expired_at'], ['refresh_key', 'refresh_key'],
];

function invalid(): never {
  throw new ApiError(400, 'input', 'QQ Cookie 登录凭据无效或不完整');
}

function normalizeId(value: string): string {
  const id = value.replace(/^o/i, '').replace(/^0+/, '');
  if (!/^\d{1,30}$/.test(id)) invalid();
  return id;
}

/** Only QQ's Python adapter uses this conversion; the Go adapter retains its native cookie. */
export function normalizeQqCredential(raw: string, required = false): string {
  if (!raw.trim()) {
    if (required) invalid();
    return '';
  }
  const pairs = new Map<string, string>();
  for (const segment of raw.split(';')) {
    const pos = segment.indexOf('=');
    if (pos < 0) continue;
    const key = segment.slice(0, pos).trim();
    const value = segment.slice(pos + 1).trim();
    if (pairs.has(key) && pairs.get(key) !== value) invalid();
    pairs.set(key, value);
  }
  if (!identityKeys.some(key => pairs.has(key))) {
    if (required) invalid();
    return '';
  }
  const checked = validateCookie(raw, 'qq');
  if (!checked.ok) invalid();
  const get = (key: string) => pairs.get(key) || '';
  const type = get('login_type');
  const rawId = type === '2' ? get('wxuin') : (get('uin') || (!type ? get('wxuin') : ''));
  const standardId = get('musicid');
  const standardKey = get('musickey');
  if ((standardId || standardKey) && !(standardId && standardKey)) invalid();
  if (rawId && standardId && normalizeId(rawId) !== normalizeId(standardId)) invalid();
  const rawKey = get('qm_keyst') || get('qqmusic_key');
  if (standardKey && rawKey && standardKey !== rawKey) invalid();
  const id = normalizeId(standardId || rawId);
  const key = standardKey || rawKey;
  if (!key || (get('str_musicid') && normalizeId(get('str_musicid')) !== id)) invalid();
  const result: Array<[string, string]> = [['musicid', id], ['musickey', key], ['str_musicid', id]];
  for (const [name, alias] of optionalFields) {
    const value = get(name) || get(alias);
    if (value) {
      if (name === 'expired_at' && !/^\d{1,20}$/.test(value)) invalid();
      result.push([name, value]);
    }
  }
  return result.map(([name, value]) => name + '=' + value).join('; ');
}
