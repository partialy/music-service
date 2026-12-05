import { randomBytes } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import express, { type Response } from 'express';
import type { AppConfig } from '../../config/env';
import { buildFrameAncestors } from '../../gateway/security/embed-guard';

const swaggerRoot = path.dirname(require.resolve('swagger-ui-dist/package.json'));
const docsifyRoot = path.dirname(require.resolve('docsify/package.json'));
const assets = {
  'assets/docsify.min.js': { file: 'lib/docsify.min.js', mime: 'application/javascript; charset=utf-8' },
  'assets/vue.css': { file: 'lib/themes/vue.css', mime: 'text/css; charset=utf-8' },
} as const;
const commonFiles = { 'docs/_coverpage.md': 'text/markdown; charset=utf-8' } as const;
const specs = {
  wy: { title: '网易云音乐 API', version: '4.34.1', home: 'home.md',
    repo: 'https://gitlab.com/Binaryify/NeteaseCloudMusicApi',
    files: { ...commonFiles, 'docs/home.md': 'text/markdown; charset=utf-8',
      'docs/favicon.ico': 'image/x-icon', 'docs/icon.png': 'image/png' },
    examples: ['/search', '/comment/music'] },
  'kg-lite': { title: '酷狗概念版 API', version: '1.6.3', home: 'README.md',
    repo: 'https://github.com/MakcRe/KuGouMusicApi',
    files: { ...commonFiles, 'docs/README.md': 'text/markdown; charset=utf-8' },
    examples: ['/search', '/top/song'] },
  kg: { title: '酷狗音乐 API', version: '1.6.3', home: 'README.md',
    repo: 'https://github.com/MakcRe/KuGouMusicApi',
    files: { ...commonFiles, 'docs/README.md': 'text/markdown; charset=utf-8' },
    examples: ['/search', '/top/song'] },
} as const;
type Engine = keyof typeof specs;
const prefix = '/upstream-docs/';
const MAX_BYTES = 8 * 1024 * 1024;

function htmlHeaders(res: Response, nonce: string, allowOrigins: readonly string[]) {
  const ancestors = buildFrameAncestors(allowOrigins, true);
  res.removeHeader('X-Frame-Options');
  res.set('Content-Security-Policy', [
    "default-src 'none'", `frame-ancestors ${ancestors}`, "sandbox allow-scripts",
    "script-src 'nonce-" + nonce + "'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self' data:", "connect-src 'self'",
    "base-uri 'none'", "form-action 'none'", "object-src 'none'", "worker-src 'none'",
  ].join('; '));
  res.set('Referrer-Policy', 'no-referrer');
  res.type('html');
}
function assetHeaders(res: Response, mime: string) {
  // Only known static files are CORS-readable for the opaque-origin iframe.
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Cross-Origin-Resource-Policy', 'cross-origin');
  res.set('Content-Type', mime);
}
function errorPage(res: Response, status: number, title: string, allowOrigins: readonly string[]) {
  htmlHeaders(res, randomBytes(16).toString('base64'), allowOrigins);
  res.status(status).send('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>原版文档</title><body style="font-family:sans-serif;padding:32px"><h2>' + title + '</h2><p>请确认对应子服务已启动，然后在管理端点击刷新。</p></body></html>');
}
async function readUpstream(url: string): Promise<Buffer> {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(8000) });
  if (!response.ok) { await response.body?.cancel(); throw new Error('Upstream document unavailable'); }
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (reader) try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BYTES) { await reader.cancel(); throw new Error('Document too large'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks);
}
function stripScripts(html: string) {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '');
}
function homeHtml(html: string, engine: Engine) {
  const spec = specs[engine];
  let safe = stripScripts(html);
  safe = safe.replace(/href="([^"]*)"/gi, (_all, href: string) => {
    if (href === '/docs' || href === '/docs/' || href === '//makcre.github.io/KuGouMusicApi/') {
      return 'href="' + prefix + engine + '/docs/"';
    }
    const target = href.startsWith('./') ? href.slice(1) : href;
    const route = target.split('?')[0] ?? '';
    if ((spec.examples as readonly string[]).includes(route)) return 'href="/api/v1/' + engine + target + '"';
    return 'aria-disabled="true" title="此示例未在管理端公开"';
  });
  if (engine === 'kg-lite') safe = safe.replace(/酷狗音乐 API/g, spec.title);
  if (engine === 'wy') {
    safe = safe.replace('<span id="api-version"></span>', '<span id="api-version">v' + spec.version + '</span>');
    safe = safe.replace('<span id="current-url"></span>', '<span id="current-url">' + prefix + engine + '/</span>');
    let n = 0;
    safe = safe.replace(/<li>/g, () => '<li><span class="number">' + (++n) + '.</span>');
  }
  return safe.replace('</head>', '<style>a[aria-disabled=true]{opacity:.5;cursor:default}</style></head>');
}
function docsHtml(html: string, engine: Engine, nonce: string) {
  const spec = specs[engine];
  const config = JSON.stringify({ name: spec.title, repo: spec.repo, coverpage: true,
    homepage: spec.home, basePath: prefix + engine + '/docs/', executeScript: false });
  const base = prefix + engine + '/assets/';
  const safe = stripScripts(html)
    .replace(/<link\b[^>]*rel=["']stylesheet["'][^>]*>/gi, '')
    .replace('</head>', '<link rel="stylesheet" href="' + base + 'vue.css"></head>');
  return safe.replace('</html>', '<script nonce="' + nonce + '">window.$docsify=' + config +
    '</script><script nonce="' + nonce + '" src="' + base + 'docsify.min.js"></script></html>');
}

export function upstreamDocsRouter(config: AppConfig) {
  const router = express.Router();
  router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  router.get(/^\/qq$/, (_req, res) => res.redirect(308, prefix + 'qq/'));
  router.get(/^\/qq\/docs$/, (_req, res) => res.redirect(308, prefix + 'qq/docs/'));
  router.get('/qq/', async (_req, res) => {
    try {
      await readUpstream(config.musicQqUrl + '/');
      htmlHeaders(res, randomBytes(16).toString('base64'), config.adminEmbedAllowOrigins);
      return res.send('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>QQ 音乐 API</title><body style="font-family:sans-serif;padding:32px"><h2>QQ 音乐 Python API 0.9.0</h2><p>服务运行正常</p><a href="/upstream-docs/qq/docs/">查看原版 OpenAPI 文档</a></body></html>');
    } catch { return errorPage(res, 503, 'QQ 音乐 API 暂时不可用', config.adminEmbedAllowOrigins); }
  });
  router.get('/qq/docs/', (_req, res) => {
    const nonce = randomBytes(16).toString('base64');
    htmlHeaders(res, nonce, config.adminEmbedAllowOrigins);
    return res.send('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QQ 音乐 OpenAPI</title><link rel="stylesheet" href="/upstream-docs/qq/assets/swagger-ui.css"></head><body><div id="swagger-ui"></div><script nonce="' + nonce + '" src="/upstream-docs/qq/assets/swagger-ui-bundle.js"></script><script nonce="' + nonce + '">SwaggerUIBundle({url:"/upstream-docs/qq/openapi.json",dom_id:"#swagger-ui",deepLinking:true,validatorUrl:null,supportedSubmitMethods:[],persistAuthorization:false,docExpansion:"list"});</script></body></html>');
  });
  router.get('/qq/openapi.json', async (_req, res) => {
    try {
      const doc: unknown = JSON.parse((await readUpstream(config.musicQqUrl + '/openapi.json')).toString('utf8'));
      if (!doc || typeof doc !== 'object' || !('openapi' in doc) || !('paths' in doc)) throw new Error('Invalid OpenAPI document');
      assetHeaders(res, 'application/json; charset=utf-8');
      return res.json({ ...doc, servers: [{ url: '/qq', description: 'QQ Python 原生直连' }] });
    } catch { return res.status(503).type('text').send('QQ OpenAPI document unavailable'); }
  });
  router.get('/qq/assets/swagger-ui.css', async (_req, res) => {
    assetHeaders(res, 'text/css; charset=utf-8');
    return res.send(await fs.readFile(path.join(swaggerRoot, 'swagger-ui.css')));
  });
  router.get('/qq/assets/swagger-ui-bundle.js', async (_req, res) => {
    assetHeaders(res, 'application/javascript; charset=utf-8');
    return res.send(await fs.readFile(path.join(swaggerRoot, 'swagger-ui-bundle.js')));
  });
  router.get(/^\/(wy|kg|kg-lite)$/,  (req, res) => { res.redirect(308, prefix + req.params[0] + '/'); });
  router.get(/^\/(wy|kg|kg-lite)\/(.*)$/, async (req, res) => {
    const engine = req.params[0] as Engine;
    const resource = req.params[1] ?? '';
    const spec = specs[engine];
    const url = engine === 'wy' ? config.musicWyUrl : engine === 'kg-lite' ? config.musicKgLiteUrl : config.musicKgUrl;
    if (resource === 'docs') return res.redirect(308, prefix + engine + '/docs/');
    const asset = assets[resource as keyof typeof assets];
    if (Object.hasOwn(assets, resource) && asset) {
      assetHeaders(res, asset.mime);
      const contents = await fs.readFile(path.join(docsifyRoot, asset.file));
      // Keep the local theme without remote Google Fonts.
      return res.send(resource.endsWith('.css')
        ? contents.toString('utf8').replace(/@import\s+url\([^)]*fonts\.googleapis\.com[^)]*\)\s*;?/gi, '')
        : contents);
    }
    if (resource === '' || resource === 'index.html' || resource === 'docs/' || resource === 'docs/index.html') {
      const nonce = randomBytes(16).toString('base64');
      const isDocs = resource.startsWith('docs/');
      try {
        const html = (await readUpstream(url + (isDocs ? '/docs/index.html' : '/'))).toString('utf8');
        htmlHeaders(res, nonce, config.adminEmbedAllowOrigins);
        return res.send(isDocs ? docsHtml(html, engine, nonce) : homeHtml(html, engine));
      } catch { return errorPage(res, 503, spec.title + ' 暂时不可用', config.adminEmbedAllowOrigins); }
    }
    const files = spec.files as Record<string, string>;
    if (!Object.hasOwn(files, resource)) return res.status(404).type('text').send('Not found');
    try {
      const raw = await readUpstream(url + '/' + resource);
      assetHeaders(res, files[resource]!);
      return res.send(raw);
    } catch { return res.status(503).type('text').send('Upstream document unavailable'); }
  });
  router.use((_req, res) => res.status(404).type('text').send('Not found'));
  return router;
}
