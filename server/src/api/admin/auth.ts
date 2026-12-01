import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import { ok } from '../types';

const COOKIE = 'music_admin_session';
const TTL = 8 * 60 * 60 * 1000;
const WINDOW = 15 * 60 * 1000;
const digest = (value: string) => createHash('sha256').update(value).digest();
const same = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
const failure = (res: Response, status: number, msg: string) =>
  res.status(status).json({ code: -1, msg, data: null, success: false });

function tokenOf(req: Request): string {
  const values = (req.get('cookie') || '').split(';').map(part => part.trim());
  const value = values.find(part => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1) || '';
  return /^[a-f0-9]{64}$/.test(value) ? value : '';
}

export function createAdminAuth(config: { username: string; password?: string; serviceToken?: string; production?: boolean; now?: () => number }) {
  const now = config.now ?? Date.now;
  const sessions = new Map<string, number>();
  const attempts = new Map<string, { count: number; until: number }>();
  let global = { count: 0, until: 0 };
  const router = Router();
  function sweep() {
    const time = now();
    for (const [id, until] of sessions) if (until <= time) sessions.delete(id);
    for (const [ip, attempt] of attempts) if (attempt.until <= time) attempts.delete(ip);
    if (global.until <= time) global = { count: 0, until: time + WINDOW };
  }
  function authenticated(req: Request) {
    const token = tokenOf(req);
    return Boolean(token && (sessions.get(digest(token).toString('hex')) ?? 0) > now());
  }
  const cookieOptions = (req: Request) => ({
    httpOnly: true, secure: req.secure || Boolean(config.production), sameSite: 'strict' as const,
    path: '/api/v1/admin',
  });
  router.use((_req, res, next) => { res.set('Cache-Control', 'private, no-store'); next(); });
  router.post('/login', (req, res) => {
    sweep();
    if (!config.password || config.password.length < 12) return failure(res, 503, '尚未配置管理员登录密码');
    if (config.production && !req.secure) return failure(res, 400, '管理后台登录必须使用 HTTPS');
    const ip = req.ip || 'unknown';
    const attempt = attempts.get(ip) ?? { count: 0, until: now() + WINDOW };
    if (attempt.count >= 5 || global.count >= 100 || (!attempts.has(ip) && attempts.size >= 10000)) {
      res.set('Retry-After', String(Math.ceil(Math.max(1, attempt.count >= 5 ? attempt.until - now() : global.until - now()) / 1000)));
      return failure(res, 429, '登录尝试过多，请稍后重试');
    }
    attempt.count++; attempts.set(ip, attempt); global.count++;
    const { username, password } = req.body ?? {};
    const validUser = typeof username === 'string' && username.length <= 128 && same(username, config.username);
    const validPassword = typeof password === 'string' && password.length <= 1024 && same(password, config.password);
    if (!validUser || !validPassword) return failure(res, 401, '用户名或密码错误');
    attempts.delete(ip);
    if (sessions.size >= 256) return failure(res, 503, '管理会话数量已达上限');
    const old = tokenOf(req); if (old) sessions.delete(digest(old).toString('hex'));
    const token = randomBytes(32).toString('hex');
    sessions.set(digest(token).toString('hex'), now() + TTL);
    res.cookie(COOKIE, token, { ...cookieOptions(req), maxAge: TTL });
    return res.json(ok({ username: config.username, expiresIn: TTL / 1000 }));
  });
  router.get('/me', (req, res) => authenticated(req)
    ? res.json(ok({ username: config.username })) : failure(res, 401, '请先登录'));
  router.post('/logout', (req, res) => {
    const token = tokenOf(req);
    if (token) sessions.delete(digest(token).toString('hex'));
    res.clearCookie(COOKIE, cookieOptions(req));
    res.json(ok(null));
  });

  const requireAdmin: RequestHandler = (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    // 个人 QQ 登录中继仅允许独立服务令牌，不允许浏览器会话调用。
    if (/^\/music\/user-login\/qq\/(create|check|cancel)\/?$/.test(req.path) && req.method === 'POST') {
      const token = req.get('X-Music-Admin-Token') || '';
      if (config.serviceToken && token && same(token, config.serviceToken)) return next();
      return failure(res, 403, '服务认证失败');
    }
    if (!authenticated(req)) return failure(res, 401, '请先登录');
    res.locals.adminAuthenticated = true;
    next();
  };
  return { router, requireAdmin };
}
