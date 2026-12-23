import type { IncomingHttpHeaders, OutgoingHttpHeaders } from 'node:http';
import type { Request, Response } from 'express';

const MAX_BODY_BYTES = 256 * 1024;

export interface CapturedBody {
  encoding: 'utf8' | 'base64';
  content: string;
  bytesObserved: number;
  truncated: boolean;
  complete: boolean;
}

class BodyCapture {
  private readonly chunks: Buffer[] = [];
  private kept = 0;
  private observed = 0;

  append(chunk: string | Uint8Array, encoding?: BufferEncoding): void {
    const bytes = typeof chunk === 'string' ? Buffer.from(chunk, encoding) : chunk;
    this.observed += bytes.byteLength;
    const length = Math.min(bytes.byteLength, MAX_BODY_BYTES - this.kept);
    if (length === 0) return;
    this.chunks.push(Buffer.from(bytes.subarray(0, length)));
    this.kept += length;
  }

  snapshotLimitReached(): boolean { return this.kept >= MAX_BODY_BYTES; }

  snapshot(complete: boolean): CapturedBody {
    const bytes = Buffer.concat(this.chunks, this.kept);
    const info = { bytesObserved: this.observed, truncated: this.observed > this.kept, complete };
    try {
      return { ...info, encoding: 'utf8', content: new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes) };
    } catch {
      return { ...info, encoding: 'base64', content: bytes.toString('base64') };
    }
  }
}

export interface GatewayErrorDetail {
  request: {
    url: string;
    method: string;
    httpVersion: string;
    headers: string[];
    body: CapturedBody;
    trailers: string[];
  };
  response: {
    status: number;
    statusMessage: string;
    headers: OutgoingHttpHeaders;
    body: CapturedBody;
  };
  error?: { name: string; message: string; stack?: string };
  upstream?: {
    url: string;
    status: number;
    headers: IncomingHttpHeaders;
    body: CapturedBody;
  };
}

export class GatewayErrorCapture {
  readonly requestBody = new BodyCapture();
  private readonly responseBody = new BodyCapture();
  private requestBodyComplete = false;
  private upstream?: GatewayErrorDetail['upstream'];
  private error?: GatewayErrorDetail['error'];

  constructor(private readonly req: Request, private readonly res: Response) {
    const capture = this.responseBody;
    const { write, end } = res;
    res.write = function (this: Response, chunk: string | Uint8Array, ...args: unknown[]) {
      if (this.statusCode >= 400) capture.append(chunk, typeof args[0] === 'string' ? args[0] as BufferEncoding : undefined);
      return Reflect.apply(write, this, [chunk, ...args]);
    };
    res.end = function (this: Response, chunk?: unknown, ...args: unknown[]) {
      if (this.statusCode >= 400 && (typeof chunk === 'string' || chunk instanceof Uint8Array)) {
        capture.append(chunk, typeof args[0] === 'string' ? args[0] as BufferEncoding : undefined);
      }
      return Reflect.apply(end, this, [chunk, ...args]);
    };
  }

  finishRequestBody(): void { this.requestBodyComplete = true; }

  recordError(error: unknown): void {
    if (error instanceof Error) this.error = { name: error.name, message: error.message, stack: error.stack };
  }

  recordUpstream(url: URL, status: number, headers: IncomingHttpHeaders, body: Uint8Array, complete = true): void {
    const capture = new BodyCapture();
    capture.append(body);
    this.upstream = { url: url.href, status, headers, body: capture.snapshot(complete) };
  }

  async recordNativeFailure(url: URL, response: globalThis.Response): Promise<void> {
    const capture = new BodyCapture();
    const reader = response.body?.getReader();
    let complete = reader === undefined;
    if (reader) {
      try {
        while (!capture.snapshotLimitReached()) {
          const { done, value } = await reader.read();
          if (done) {
            complete = true;
            break;
          }
          capture.append(value);
        }
      } catch {
        // 保留读取到的片段，原上游错误由调用层继续处理。
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    }
    const headers: IncomingHttpHeaders = Object.fromEntries(response.headers);
    if (response.headers.has('set-cookie')) headers['set-cookie'] = response.headers.getSetCookie();
    this.upstream = { url: url.href, status: response.status, headers, body: capture.snapshot(complete) };
  }

  snapshot(status: number, completed: boolean): GatewayErrorDetail {
    const hasBody = Number(this.req.headers['content-length'] ?? 0) > 0 || Boolean(this.req.headers['transfer-encoding']);
    return {
      request: {
        url: this.req.originalUrl,
        method: this.req.method,
        httpVersion: this.req.httpVersion,
        headers: this.req.rawHeaders,
        body: this.requestBody.snapshot(!hasBody || this.requestBodyComplete),
        trailers: this.req.rawTrailers,
      },
      response: {
        status,
        statusMessage: this.res.statusMessage,
        headers: this.res.getHeaders(),
        body: this.responseBody.snapshot(completed),
      },
      error: this.error,
      upstream: this.upstream,
    };
  }
}

export function gatewayErrorCapture(res: Response): GatewayErrorCapture | undefined {
  return res.locals.errorCapture as GatewayErrorCapture | undefined;
}
