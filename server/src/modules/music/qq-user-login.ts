import express from 'express';
import { randomUUID, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { ApiError, respond } from '../../api/types';
import { validateCookie } from '../platform-credentials/validate-cookie';
import type { MusicEngineClient } from './engine-client';

type LoginType = 'qq' | 'wx';
type Session = { owner: string; loginType: LoginType; expiresAt: number; key?: string; checking?: boolean; nextCheck: number };
type Engine = Pick<MusicEngineClient, 'invoke'>;
const ownerSchema = z.string().regex(/^[a-f0-9]{64}$/);
const sessionSchema = z.object({ owner: ownerSchema, sessionId: z.string().uuid() }).strict();
const createSchema = z.object({ owner: ownerSchema, loginType: z.enum(['qq', 'wx']) }).strict();

function invalidSession(): never {
  throw new ApiError(400, 'input', 'Login session unavailable or expired');
}

function imageUrl(value: unknown): string {
  if (typeof value === 'string' && value.length <= 262144) {
    if (/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return value;
    try {
      const u = new URL(value);
      if (u.origin === 'https://open.weixin.qq.com' && !u.username && !u.password &&
        /^\/connect\/qrcode\/[A-Za-z0-9_-]+$/.test(u.pathname) && !u.search && !u.hash) return u.href;
    } catch { /* Invalid upstream image. */ }
  }
  throw new ApiError(502, 'upstream', 'Invalid login image');
}

function decode(raw: string): Record<string, unknown> {
  try {
    const data = JSON.parse(raw);
    if (data && typeof data === 'object' && !Array.isArray(data)) return data;
  } catch { /* Never expose the upstream payload. */ }
  throw new ApiError(502, 'upstream', 'Invalid login response');
}

function loginCookie(data: Record<string, unknown>): string {
  let raw = data.cookie;
  if (typeof raw !== 'string' || !raw.trim()) {
    if (!data.cookies || typeof data.cookies !== 'object' || Array.isArray(data.cookies)) {
      throw new ApiError(502, 'upstream', 'Login returned no cookie');
    }
    const entries = Object.entries(data.cookies);
    if (entries.some(([k, v]) => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(k) || typeof v !== 'string' || /[;\r\n]/.test(v))) {
      throw new ApiError(502, 'upstream', 'Invalid login cookie');
    }
    raw = entries.map(([k, v]) => k + '=' + v).join('; ');
  }
  const result = validateCookie(raw);
  if (!result.ok) throw new ApiError(502, 'upstream', 'Invalid login cookie');
  return result.value;
}

/** Private device/account sessions. No CredentialStore dependency; cookies are returned once. */
export class QqUserLoginSessions {
  private readonly sessions = new Map<string, Session>();
  constructor(private readonly engine: Engine, private readonly now = Date.now) {}

  private sweep() {
    for (const [id, s] of this.sessions) if (s.expiresAt <= this.now()) this.sessions.delete(id);
  }

  async create(owner: string, loginType: LoginType) {
    this.sweep();
    if ([...this.sessions.values()].some(s => s.owner === owner)) {
      throw new ApiError(409, 'input', 'Cancel the current login session first');
    }
    if (this.sessions.size >= 64) throw new ApiError(503, 'server', 'Too many login sessions');
    const id = randomUUID();
    const session: Session = { owner, loginType, expiresAt: this.now() + 300000, nextCheck: 0 };
    this.sessions.set(id, session); // Reserve before awaiting the engine.
    try {
      const data = decode(await this.engine.invoke('qq', 'login.create', { loginType }));
      if (this.sessions.get(id) !== session || session.expiresAt <= this.now()) invalidSession();
      if (typeof data.key !== 'string' || !data.key || data.key.length > 65536) {
        throw new ApiError(502, 'upstream', 'Invalid login session');
      }
      const expires = Number(data.expires_at) * 1000;
      if (!Number.isFinite(expires) || expires <= this.now()) throw new ApiError(502, 'upstream', 'Invalid login expiry');
      session.expiresAt = Math.min(session.expiresAt, expires);
      session.key = data.key;
      const image = imageUrl(data.image_url ?? data.imageUrl);
      return { sessionId: id, imageUrl: image, expiresAt: session.expiresAt, status: 'waiting' as const };
    } catch (err) {
      this.sessions.delete(id);
      throw err;
    }
  }

  async check(owner: string, id: string) {
    this.sweep();
    const session = this.sessions.get(id);
    if (!session || session.owner !== owner || !session.key) invalidSession();
    if (session.checking || session.nextCheck > this.now()) throw new ApiError(429, 'input', 'Login check too frequent');
    session.checking = true;
    session.nextCheck = this.now() + 2000;
    try {
      const data = decode(await this.engine.invoke('qq', 'login.check', { loginType: session.loginType, key: session.key }));
      if (this.sessions.get(id) !== session || session.expiresAt <= this.now()) invalidSession();
      if (data.status === 'success') {
        this.sessions.delete(id);
        return { status: 'success' as const, cookie: loginCookie(data) };
      }
      if (data.status === 'expired' || data.status === 'failed') {
        this.sessions.delete(id);
        return { status: data.status };
      }
      if (data.status === 'waiting' || data.status === 'scanned') return { status: data.status };
      throw new ApiError(502, 'upstream', 'Invalid login status');
    } finally {
      session.checking = false;
    }
  }

  cancel(owner: string, id: string) {
    this.sweep();
    if (this.sessions.get(id)?.owner === owner) this.sessions.delete(id);
    return { status: 'cancelled' as const };
  }
}

/** Internal relay only. Reuse the existing service token, never forward it to clients. */
export function createQqUserLoginRouter(engine: Engine, serviceToken?: string) {
  const router = express.Router();
  const sessions = new QqUserLoginSessions(engine);
  router.use((req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    const supplied = Buffer.from(req.get('X-Music-Admin-Token') ?? '');
    const expected = Buffer.from(serviceToken ?? '');
    if (expected.length < 16 || supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      return next(new ApiError(403, 'input', 'Service token required'));
    }
    next();
  });
  router.post('/create', async (req, res) => {
    const input = createSchema.safeParse(req.body);
    if (!input.success) throw new ApiError(400, 'input', 'Invalid login request');
    const result = await sessions.create(input.data.owner, input.data.loginType);
    respond(res, 200, 'success', 'OK', result);
  });
  router.post('/check', async (req, res) => {
    const input = sessionSchema.safeParse(req.body);
    if (!input.success) throw new ApiError(400, 'input', 'Invalid login request');
    const result = await sessions.check(input.data.owner, input.data.sessionId);
    respond(res, 200, 'success', 'OK', result);
  });
  router.post('/cancel', (req, res) => {
    const input = sessionSchema.safeParse(req.body);
    if (!input.success) throw new ApiError(400, 'input', 'Invalid login request');
    respond(res, 200, 'success', 'OK', sessions.cancel(input.data.owner, input.data.sessionId));
  });
  return router;
}
