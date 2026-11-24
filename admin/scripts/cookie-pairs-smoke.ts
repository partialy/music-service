import assert from 'node:assert/strict';
import { emptyCookiePair, validateCookiePairs, type CookiePair } from '../src/pages/music/cookie-pairs';

const rows = (...pairs: [string, string][]): CookiePair[] =>
  pairs.map(([key, value], id) => ({ id, key, value }));

assert.deepEqual(emptyCookiePair(), { id: 0, key: '', value: '' });
assert.deepEqual(validateCookiePairs(rows(['token', 'abc=='], ['', 'ignored'], ['userid', ''], ['  ', 'ignored'], [' x ', ' 3 ']), 'kg'),
  { ok: true, value: 'token=abc==; userid=; x=3' });
assert.deepEqual(validateCookiePairs(rows(['', 'anything;='], ['a', '']), 'wy'), { ok: true, value: 'a=' });
assert.deepEqual(validateCookiePairs(rows(['access_token', 'abc=='], ['market', 'CN']), 'lib-spotify'),
  { ok: true, value: 'access_token=abc==; market=CN' });
assert.deepEqual(validateCookiePairs(rows(['media-user-token', 'abc'], ['storefront', 'cn']), 'lib-apple'),
  { ok: true, value: 'media-user-token=abc; storefront=cn' });
assert.deepEqual(validateCookiePairs(rows(['a', '"abc=="'], ['b', 'x&y=z']), 'kg-lite'),
  { ok: true, value: 'a="abc=="; b=x&y=z' });

const invalid = [
  [rows(['', 'ignored']), 'kg', /至少填写/],
  [rows(['', ''], ['a', '1'], ['a', '2']), 'kg', /第 3 行.*重复/],
  [rows(['a=b', '1']), 'kg', /第 1 行.*键名/],
  [rows(['a;b', '1']), 'kg', /第 1 行.*键名/],
  [rows(['a', '1; b=2']), 'kg', /第 1 行.*分隔符/],
  [rows(['a', '1\n2']), 'kg', /第 1 行.*控制字符/],
  [rows(['', ''], ['Path', '/']), 'kg', /第 2 行.*Set-Cookie/],
  [rows(['a', 'x'.repeat(16384)]), 'kg', /16384/],
  [rows(['access_token', 'a&market=CN']), 'lib-spotify', /第 1 行.*分隔符/],
  [rows(['', ''], ['a', 'not valid']), 'kg', /第 2 行.*非法字符/],
] as const;
for (const [input, target, pattern] of invalid) {
  const result = validateCookiePairs(input, target);
  assert.equal(result.ok, false);
  if (!result.ok) assert.match(result.message, pattern);
}
console.log('Cookie pair smoke passed: blank keys ignored, blank values kept, normalization, row validation, separator injection and provider compatibility');
