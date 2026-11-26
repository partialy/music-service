import { createGatewayAxios, type QueryParamsLike } from './gateway';

export interface MusicServiceOptions {
  /** 网关转发到 music-service 的基地址，可包含服务路径前缀。 */
  baseURL: string;
  signKey: string;
  signAs?: string;
  timeout?: number;
}

export type MusicServiceTransport = ReturnType<typeof createTransport>;

export function createTransport({ baseURL, signKey, signAs, timeout = 35_000 }: MusicServiceOptions) {
  const base = new URL(baseURL);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new TypeError('baseURL 必须是可带路径前缀的 HTTP(S) 地址');
  }
  if (!signKey.trim()) throw new TypeError('signKey 不能为空');

  const http = createGatewayAxios({ signKey, signAs }, { timeout, maxRedirects: 0 });
  const serviceUrl = `${base.origin}${base.pathname.replace(/\/+$/, '')}`;

  return {
    async get(path: string, params: QueryParamsLike): Promise<unknown> {
      const response = await http.get<unknown>(`${serviceUrl}${path}`, { params });
      return unwrap(response.data);
    },
    async post(path: string, body: object): Promise<unknown> {
      const response = await http.post<unknown>(`${serviceUrl}${path}`, body);
      return unwrap(response.data);
    },
  };
}

function unwrap(response: unknown): unknown {
  if (!isRecord(response) || typeof response.code !== 'number' || typeof response.success !== 'boolean') {
    throw new Error('music-service 响应格式无效');
  }
  if (response.code !== 0 || !response.success) {
    const message = typeof response.msg === 'string' ? response.msg : '请求失败';
    throw new Error(`music-service ${response.code} ${message}`);
  }
  return response.data;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
