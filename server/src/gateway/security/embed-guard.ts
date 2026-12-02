import type { Request, RequestHandler, Response } from 'express';
import type { AppConfig } from '../../config/env';

const FORBIDDEN_EMBED_HTML = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>访问受限</title>
  <style>
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f8fafc; color: #0f172a; font-family: system-ui, -apple-system, sans-serif; }
    .box { max-width: 440px; padding: 28px 32px; background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; box-shadow: 0 10px 30px rgba(15,23,42,.06); text-align: center; }
    h1 { margin: 0 0 10px; font-size: 18px; }
    p { margin: 0; font-size: 14px; color: #64748b; line-height: 1.6; }
  </style>
</head>
<body>
  <div class="box">
    <h1>仅支持受信任系统内嵌访问</h1>
    <p>此管理面板禁止在浏览器中直接打开，请通过已授权的主系统控制台 iframe 进入。</p>
  </div>
</body>
</html>`;

export function buildFrameAncestors(allowOrigins: readonly string[], includeSelf = false): string {
  const sources: string[] = [];
  if (includeSelf) sources.push("'self'");
  for (const origin of allowOrigins) {
    if (!sources.includes(origin)) sources.push(origin);
  }
  return sources.length > 0 ? sources.join(' ') : "'none'";
}

function originFromReferer(referer: string | undefined): string | null {
  if (!referer) return null;
  try {
    return new URL(referer).origin;
  } catch {
    return null;
  }
}

export function isEmbedRequestAllowed(req: Request, allowOrigins: readonly string[], allowDirect: boolean): boolean {
  if (allowDirect) return true;
  if (allowOrigins.length === 0) return false;
  const fetchDest = (req.get('sec-fetch-dest') ?? '').trim().toLowerCase();
  const refererOrigin = originFromReferer(req.get('referer'));

  // 现代浏览器会在导航请求中携带 Sec-Fetch-Dest
  if (fetchDest) {
    if (fetchDest !== 'iframe') return false;
    // 若存在 Referer 且能解析出 Origin，则进一步校验是否命中白名单
    if (refererOrigin && !allowOrigins.includes(refererOrigin)) return false;
    return true;
  }
  // 兼容未发送 Sec-Fetch-Dest 的客户端：必须具备命中白名单的 Referer
  return Boolean(refererOrigin && allowOrigins.includes(refererOrigin));
}

export function applyAdminEmbedHeaders(res: Response, allowOrigins: readonly string[], allowDirect: boolean): void {
  res.removeHeader('X-Frame-Options');
  if (allowDirect) {
    const ancestors = buildFrameAncestors(allowOrigins, true);
    res.set('Content-Security-Policy', `frame-ancestors ${ancestors}`);
    return;
  }
  const ancestors = buildFrameAncestors(allowOrigins, false);
  res.set('Content-Security-Policy', `frame-ancestors ${ancestors}`);
}

/**
 * 保护管理面板 HTML 入口：禁止浏览器顶层直接访问，仅允许白名单内 iframe 内嵌。
 */
export function createAdminHtmlGuard(config: Pick<AppConfig, 'adminEmbedAllowOrigins' | 'adminEmbedAllowDirect'>): RequestHandler {
  return (req, res, next) => {
    applyAdminEmbedHeaders(res, config.adminEmbedAllowOrigins, config.adminEmbedAllowDirect);
    if (!isEmbedRequestAllowed(req, config.adminEmbedAllowOrigins, config.adminEmbedAllowDirect)) {
      res.status(403).set('Cache-Control', 'no-store').type('html').send(FORBIDDEN_EMBED_HTML);
      return;
    }
    next();
  };
}

/**
 * 管理接口白名单 CORS 中间件：支持已授权的外部 Admin 系统直接调用 /api/v1/admin/*。
 */
export function createAdminCorsMiddleware(allowOrigins: readonly string[]): RequestHandler {
  const allowed = new Set(allowOrigins);
  return (req, res, next) => {
    const origin = req.get('origin');
    if (origin && allowed.has(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Accept, X-Request-Id, X-Music-Credential');
      res.set('Access-Control-Allow-Credentials', 'true');
      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  };
}
