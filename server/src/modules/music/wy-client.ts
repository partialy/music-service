import type { AppConfig } from '../../config/env';
import { ApiError } from '../../api/types';
import { cookieMap } from './types';

const secretKey = /^(cookie|cookies|set-cookie|authorization|token|access_token|refresh_token|client_secret|password|userid_token|user_token|MUSIC_U|MUSIC_A|MUSIC_R|__csrf)$/i;
function unsafe(value: unknown, secrets: string[]): boolean {
  if (typeof value === 'string') return secrets.some(s => s.length >= 8 && value.includes(s));
  if (Array.isArray(value)) return value.some(v => unsafe(v, secrets));
  if (value && typeof value === 'object') return Object.entries(value).some(([k,v]) => secretKey.test(k) || unsafe(v,secrets));
  return false;
}
export class WyClient {
  constructor(private config: AppConfig) {}
  async health(): Promise<boolean> {
    try {
      const r = await fetch(this.config.musicWyUrl + '/', { signal: AbortSignal.timeout(2500), redirect: 'error' });
      await r.body?.cancel(); return r.ok;
    } catch { return false; }
  }
  async call(path: string, params: URLSearchParams, credential = ''): Promise<string> {
    const signal = AbortSignal.timeout(this.config.musicWyTimeoutMs);
    const query = params.toString();
    try {
      const cookie = Object.entries(cookieMap(credential)).map(([k,v]) => k + '=' + v).join('; ');
      if (credential && !cookie) throw new ApiError(400, 'input', 'Invalid WY Cookie');
      const response = await fetch(this.config.musicWyUrl + path + (query ? '?' + query : ''), {
        headers: { Accept: 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, signal, redirect: 'error',
      });
      const chunks: Uint8Array[] = [];
      let length = 0;
      const reader = response.body?.getReader();
      if (reader) try {
        for (;;) {
          const {done,value} = await reader.read(); if (done) break;
          length += value.byteLength;
          if (length > this.config.musicGoMaxResponseBytes) { await reader.cancel(); throw new ApiError(502,'upstream','WY response too large'); }
          chunks.push(value);
        }
      } finally {reader.releaseLock();}
      if (!response.ok) throw new ApiError(502,'upstream','WY upstream request failed');
      const raw = new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks));
      let data: unknown;
      try {data = JSON.parse(raw);} catch {throw new ApiError(502,'upstream','Invalid WY JSON response');}
      if (unsafe(data, [cookie, ...Object.values(cookieMap(cookie))])) throw new ApiError(502,'upstream','Unsafe WY response');
      // Preserve native JSON even for upstream business errors; caller checks native status/error_code.
      return raw;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      if (signal.aborted) throw new ApiError(504,'timeout','WY request timed out');
      throw new ApiError(503,'server','WY engine is not connected');
    }
  }
}
