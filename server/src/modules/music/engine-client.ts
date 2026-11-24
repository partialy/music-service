import { ApiError } from '../../api/types';
import type { AppConfig } from '../../config/env';
import type { Response } from 'express';

export class MusicEngineClient {
  constructor(private readonly config: AppConfig) {}
  async health(): Promise<unknown> { return JSON.parse((await this.call('/healthz')).raw); }
  async platforms(): Promise<string> { return (await this.call('/platforms')).raw; }
  async invoke(platform: string, action: string, params: Record<string, unknown>, credential = '', requestId = ''): Promise<string> {
    return (await this.invokeWithCookies(platform, action, params, credential, requestId, false)).raw;
  }
  async invokeWithCookies(platform: string, action: string, params: Record<string, unknown>, credential = '', requestId = '', captureCookies = false) {
    return this.call('/invoke', { platform, action, params, credential, request_id: requestId, ...(captureCookies ? { capture_cookies: true } : {}) });
  }
  private async call(path: string, body?: unknown): Promise<{raw: string; cookies: string[]}> {
    if (!this.config.musicGoToken && path !== '/healthz') throw new ApiError(503, 'server', 'Music engine is not configured');
    const signal = AbortSignal.timeout(path === '/healthz' ? 2500 : this.config.musicGoTimeoutMs + 2000);
    let cookies: string[] = [];
    try {
      const response = await fetch(this.config.musicGoUrl + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { Authorization: 'Bearer ' + (this.config.musicGoToken ?? ''), Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body), signal, redirect: 'error',
      });
      cookies = response.headers.getSetCookie();
      const reader = response.body?.getReader();
      const chunks: Uint8Array[] = [];
      let length = 0;
      if (reader) try {
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          length += value.byteLength;
          if (length > this.config.musicGoMaxResponseBytes) {
            await reader.cancel(); throw new ApiError(502, 'upstream', 'Music engine response too large');
          }
          chunks.push(value);
        }
      } finally { reader.releaseLock(); }
      const raw = new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
      let parsed: unknown;
      try { parsed = JSON.parse(raw); } catch { throw new ApiError(502, 'upstream', 'Invalid music engine response'); }
      if (!response.ok) {
        const status = response.status;
        if (status === 400) throw new ApiError(400, 'input', (parsed as { message?: string })?.message ?? 'Invalid music request');
        if (status === 501) throw new ApiError(501, 'input', 'Platform does not support this action');
        if (status === 504) throw new ApiError(504, 'timeout', 'Music engine timed out');
        if (status === 503) throw new ApiError(503, 'server', 'Music engine unavailable or busy');
        if (status === 401 || status === 403) throw new ApiError(503, 'server', 'Music engine authentication failed');
        throw new ApiError(502, 'upstream', 'Upstream operation failed');
      }
      return { raw, cookies };
    } catch (err) {
      if (err instanceof ApiError) throw Object.assign(err, { cookies });
      if (signal.aborted) throw new ApiError(504, 'timeout', 'Music engine timed out');
      throw new ApiError(503, 'server', 'Music engine is not connected');
    }
  }
}

// Go JSON was validated by the HTTP client. Keep its exact numeric representation.
export function rawSuccess(res: Response, raw: string): void {
  res.locals.outcome = 'success';
  res.status(200).type('application/json').send('{"code":0,"msg":"OK","data":' + raw + ',"success":true}');
}
