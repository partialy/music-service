import type { Request, RequestHandler, Response } from 'express';
import { ApiCode } from '../../api/codes';
import type { SystemConfigService } from '../../services/system-config.service';

class DynamicSlidingWindow {
  private readonly attempts = new Map<string, number[]>();

  checkAndConsume(key: string, max: number, windowMs: number, now = Date.now()): { allowed: boolean; retryAfterSec: number } {
    const cutoff = now - windowMs;
    const recent = (this.attempts.get(key) ?? []).filter((t) => t > cutoff);
    if (recent.length >= max) {
      this.attempts.set(key, recent);
      const oldest = recent[0] ?? now;
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
    }
    recent.push(now);
    this.attempts.set(key, recent);
    if (this.attempts.size > 10_000) this.sweep(cutoff);
    return { allowed: true, retryAfterSec: 0 };
  }

  private sweep(cutoff: number): void {
    for (const [key, list] of this.attempts) {
      const kept = list.filter((t) => t > cutoff);
      if (kept.length) this.attempts.set(key, kept);
      else this.attempts.delete(key);
    }
  }
}

function clientKey(req: Request): string {
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
}

function rejectRateLimited(res: Response, retryAfterSec: number): void {
  res.set('Retry-After', String(retryAfterSec));
  res.status(429).json({
    code: ApiCode.RateLimited,
    msg: '请求过于频繁，请稍后重试',
    data: null,
    success: false,
  });
}

/**
 * 公开音乐网关动态限流中间件：实时读取网关配置中的开关与窗口参数。
 */
export function createGatewayRateLimiter(
  systemConfig: SystemConfigService,
  allowInDevelopment = false,
): RequestHandler {
  const window = new DynamicSlidingWindow();
  return (req, res, next) => {
    if (!allowInDevelopment && process.env.NODE_ENV === 'development') return next();
    const settings = systemConfig.get();
    if (!settings.rateLimitEnabled || settings.rateLimitMax <= 0) return next();
    const { allowed, retryAfterSec } = window.checkAndConsume(
      clientKey(req),
      settings.rateLimitMax,
      settings.rateLimitWindowMs,
    );
    if (!allowed) {
      rejectRateLimited(res, retryAfterSec);
      return;
    }
    next();
  };
}
