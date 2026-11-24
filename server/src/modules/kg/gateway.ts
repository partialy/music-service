import { ApiError } from '../../api/types';
import { record, upstreamResult, type Cookies, type Inputs, type Result } from '../music/types';
import { kgRoutes } from './route-manifest';

type LegacyModule = (input: Inputs, request: (options: Inputs) => Promise<unknown>) => Promise<unknown>;
const transport = require('./legacy/util/request') as { createRequest: (options: Inputs) => Promise<unknown> };

export const managedKgRoutes = new Set(['/search', '/search/hot', '/search/suggest', '/search/default',
  '/song/url', '/song/url/new', '/search/lyric', '/lyric', '/album/detail', '/album/songs',
  '/playlist/track/all', '/top/playlist', '/rank/list', '/rank/audio']);

export async function callKg(route: string, input: Inputs, cookie: Cookies, timeout: number): Promise<Result> {
  if (!Object.hasOwn(kgRoutes, route)) throw new ApiError(404, 'input', 'Route not found');
  const name = kgRoutes[route];
  if (route === '/playlist/pic/upload' && !Buffer.isBuffer(input.data)) {
    throw new ApiError(400, 'input', 'An image request body is required');
  }
  const handler = require('./legacy/module/' + name) as LegacyModule;
  try {
    const response = record(await handler({ ...input, cookie }, (options) =>
      transport.createRequest({ ...options, timeout })));
    return decode(response);
  } catch (error) {
    const response = record(error);
    if (typeof response.status === 'number' && Object.hasOwn(response, 'body')) return decode(response, true);
    if (response.code === 'ECONNABORTED' || response.code === 'ETIMEDOUT') {
      throw new ApiError(504, 'timeout', 'Upstream request timed out');
    }
    throw new ApiError(502, 'upstream', 'KuGou request failed');
  }
}
function decode(response: Inputs, rejected = false): Result {
  const status = typeof response.status === 'number' && response.status >= 200 && response.status <= 599 ? response.status : 502;
  const data = response.body;
  const fields = record(data);
  const failed = rejected || fields.status === 0 || fields.success === false ||
    (fields.error_code !== undefined && fields.error_code !== 0 && fields.error_code !== '0');
  const result = upstreamResult(status, data, failed);
  if (response.timedOut === true) result.outcome = 'timeout';
  if (Array.isArray(response.cookie)) {
    result.cookies = response.cookie.filter((value): value is string => typeof value === 'string' && !/[\r\n]/.test(value));
  }
  return result;
}
