const assert = require('node:assert/strict');
const http = require('node:http');
const { once } = require('node:events');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');

async function main() {
  const received = [];
  const mock = http.createServer((req, res) => {
    received.push({ url: req.url, cookie: req.headers.cookie, authorization: req.headers.authorization });
    res.setHeader('Set-Cookie', 'token=never-forward');
    if (req.url === '/') return res.end('<html><head></head><body><span id="api-version"></span><a href="/docs">查看文档</a><a href="./login.html">登录</a><script src="https://example.com/script.js"></script></body></html>');
    if (req.url === '/docs/index.html') return res.end('<html><head><link rel="stylesheet" href="//example.com/theme.css"></head><body><div id="app"></div><script src="https://example.com/track.js"></script></body></html>');
    if (['/docs/home.md', '/docs/README.md', '/docs/_coverpage.md'].includes(req.url)) return res.end('# Original docs');
    res.writeHead(404).end();
  }).listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const u = 'http://127.0.0.1:' + mock.address().port;
  const db = openDatabase(':memory:');
  const c = loadConfig({
    MUSIC_WY_URL: u,
    MUSIC_KG_URL: u,
    MUSIC_KG_LITE_URL: u,
    ADMIN_EMBED_ALLOW_ORIGINS: '["https://admin.example.com","https://ops.example.com"]',
  });
  const services = buildServices(c, db);
  const server = createApp(c, services, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/upstream-docs/';
  try {
    for (const e of ['wy', 'kg', 'kg-lite']) {
      const url = base + e + '/';
      const r = await fetch(url, { headers: { Cookie: 'secret=1', Authorization: 'Bearer secret' } });
      assert.equal(r.status, 200);
      assert.equal(r.headers.get('set-cookie'), null);
      assert.equal(r.headers.get('x-frame-options'), null);
      const csp = r.headers.get('content-security-policy');
      assert.match(csp, /frame-ancestors 'self' https:\/\/admin\.example\.com https:\/\/ops\.example\.com/);
      const html = await r.text();
      assert.ok(html.includes('/upstream-docs/' + e + '/docs/'));
      assert.ok(!html.includes('example.com/script'));
      assert.ok(html.includes('aria-disabled="true"'));
      assert.equal(received.at(-1).cookie, undefined);
      assert.equal(received.at(-1).authorization, undefined);
      const d = await fetch(url + 'docs/');
      assert.equal(d.status, 200);
      const content = await d.text();
      assert.ok(content.includes('/upstream-docs/' + e + '/assets/docsify.min.js'));
      assert.ok(!content.includes('example.com/track'));
      assert.match(d.headers.get('content-security-policy'), /sandbox allow-scripts/);
      assert.match(d.headers.get('content-security-policy'), /nonce-/);
      const md = await fetch(url + 'docs/' + (e === 'wy' ? 'home.md' : 'README.md'), { headers: { Origin: 'null' } });
      assert.equal(md.status, 200);
      assert.equal(md.headers.get('access-control-allow-origin'), '*');
      assert.equal(await md.text(), '# Original docs');
      assert.equal((await fetch(url + 'assets/docsify.min.js')).status, 200);
      assert.equal((await fetch(url + 'assets/vue.css')).status, 200);
      const before = received.length;
      for (const route of ['login', 'docs/secret.md', 'docs/sw.js', 'docs/%2e%2e%2flogin', 'assets/../../login']) {
        assert.equal((await fetch(url + route)).status, 404);
      }
      assert.equal((await fetch(url + 'docs/', { method: 'POST' })).status, 404);
      assert.equal(received.length, before);
      const canonical = await fetch(url + 'docs', { redirect: 'manual' });
      assert.equal(canonical.status, 308);
      assert.equal(canonical.headers.get('location'), '/upstream-docs/' + e + '/docs/');
    }
    assert.equal((await fetch(base + 'unknown/')).status, 404);
    console.log('Upstream docs smoke passed: native pages, nested iframe CSP, sandbox, static assets, route boundary');
  } finally {
    services.logger.stop();
    await new Promise((r) => server.close(r));
    db.close();
    await new Promise((r) => mock.close(r));
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
