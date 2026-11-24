import { ApiError } from '../../api/types';
import { record, type Cookies, type Result } from '../music/types';

type Request = (url: URL, cookies: Cookies, timeout: number, headers?: Record<string, string>) => Promise<Result>;
type Attempt = { name: string; run: () => Promise<Result> };

export async function searchSodaTrack(
  keyword: string, offset: number, limit: number, cookies: Cookies, timeout: number,
  web: () => Promise<Result>, request: Request, env = process.env,
): Promise<Result> {
  const attempts: Attempt[] = [];
  if (env.SODA_PC_SEARCH_URL) {
    attempts.push({ name: 'pc', run: () => searchAuthorizedPc(env, keyword, offset, limit, timeout, request) });
  }
  attempts.push({ name: 'web', run: web });
  attempts.push({ name: 'android', run: () => {
    const url = new URL('https://api.qishui.com/luna/search/track');
    const query = new URLSearchParams({
      device_platform: 'android', os: 'android', app_name: 'luna',
      version_code: '100198030', version_name: '19.8.0', language: 'zh',
      q: keyword, cursor: String(offset), count: String(limit), aid: '386088', _rticket: String(Date.now()),
    });
    if (env.SODA_ANDROID_DEVICE_ID) query.set('device_id', env.SODA_ANDROID_DEVICE_ID);
    if (env.SODA_ANDROID_IID) query.set('iid', env.SODA_ANDROID_IID);
    if (env.SODA_ANDROID_CDID) query.set('cdid', env.SODA_ANDROID_CDID);
    url.search = query.toString();
    return request(url, cookies, timeout, { Referer: 'https://www.qishui.com/' });
  } });

  const failures: string[] = [];
  for (const { name, run } of attempts) {
    try {
      const result = await run();
      const issue = checkSearchResult(result);
      if (!issue) return result;
      failures.push(name + ': ' + issue);
    } catch (error) {
      const reason = error instanceof ApiError && error.status === 504 ? 'timeout' : 'request failed';
      failures.push(name + ': ' + reason);
    }
  }
  throw new ApiError(502, 'upstream', 'Soda track search failed (' + failures.join('; ') + ')');
}

function checkSearchResult(result: Result): string | undefined {
  if (result.status < 200 || result.status >= 300) return 'HTTP ' + result.status;
  if (result.data === null || typeof result.data === 'string' && !result.data.trim()) return 'empty response';
  if (typeof result.data !== 'object' || Array.isArray(result.data)) return 'invalid JSON object';
  const body = record(result.data);
  if (Object.hasOwn(body, 'status_code') && body.status_code !== 0 && body.status_code !== null) {
    return typeof body.status_code === 'number' ? 'status_code=' + body.status_code : 'invalid status_code';
  }
  if (result.outcome !== 'success') return 'upstream rejected the request';
  if (body.result_groups != null && !Array.isArray(body.result_groups)) return 'invalid result_groups';
  return undefined;
}

function searchAuthorizedPc(
  env: NodeJS.ProcessEnv, keyword: string, offset: number, limit: number, timeout: number, request: Request,
) {
  const url = new URL(env.SODA_PC_SEARCH_URL!);
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('Invalid Soda PC service URL');
  url.searchParams.set('q', keyword);
  url.searchParams.set('cursor', String(offset));
  url.searchParams.set('count', String(limit));
  const headers: Record<string, string> = {};
  if (env.SODA_PC_SEARCH_TOKEN) headers.Authorization = 'Bearer ' + env.SODA_PC_SEARCH_TOKEN;
  // The operator-configured adapter authenticates upstream using its own authorized connection.
  return request(url, {}, timeout, headers);
}
