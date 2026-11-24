import { validateCookie, type CookieValidation } from './validate-cookie';

export type CookiePair = { id: number; key: string; value: string };
export const emptyCookiePair = (id = 0): CookiePair => ({ id, key: '', value: '' });

export function validateCookiePairs(rows: CookiePair[] | undefined, target = ''): CookieValidation {
  const pairs: string[] = [];
  const indices: number[] = [];
  const invalid = (index: number, reason: string): CookieValidation => ({
    ok: false, message: '第 ' + (index + 1) + ' 行' + reason,
  });
  for (const [index, row] of (rows ?? []).entries()) {
    const key = (row.key ?? '').trim();
    if (!key) continue; // Empty keys are ignored, even when a value was entered.
    const value = row.value ?? '';
    if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(row.key + value)) {
      return invalid(index, '不能包含换行、Tab 或其他控制字符');
    }
    if (!/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key)) {
      return invalid(index, '的键名包含非法字符');
    }
    // Never allow one input row to inject another key/value pair.
    if (value.includes(';') || (target === 'lib-spotify' && (key.includes('&') || value.includes('&')))) {
      return invalid(index, '不能包含 Cookie 分隔符，请将不同键值对拆成多行');
    }
    pairs.push(key + '=' + value);
    indices.push(index);
  }
  if (!pairs.length) return { ok: false, message: '请至少填写一行非空键名' };
  const checked = validateCookie(pairs.join('; '), target);
  if (!checked.ok) {
    return { ok: false, message: checked.message.replace(/^第 (\d+) 项/, (_, n: string) =>
      '第 ' + ((indices[Number(n) - 1] ?? Number(n) - 1) + 1) + ' 行') };
  }
  return checked;
}
