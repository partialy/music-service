const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { gzipSync } = require('node:zlib');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');

const nativeBody = '{"code":200,"status":1,"native":9007199254740993}';

async function main() {
  const seen = [];
  const mocks = [];
  for (const engine of ['kg', 'wy', 'kg-lite']) {
    const mock = http.createServer(async (req, res) => {
      const chunks = [];
      for await (const c of req) chunks.push(c);
      const body = Buffer.concat(chunks);
      seen.push({ engine, url: req.url, method: req.method, headers: req.headers, body });
      res.setHeader('Set-Cookie', ['a=first; Path=/; Domain=upstream.invalid; HttpOnly', 'b=second; Path=/; Expires=Wed, 21 Oct 2030 07:28:00 GMT']);
      res.setHeader('X-Native-Header', 'native');
      const p = req.url.split('?')[0];
      if (p === '/binary') { res.setHeader('Content-Type', 'application/octet-stream'); return res.end(body); }
      if (p === '/redirect') { res.writeHead(302, { Location: '/native/test?next=1' }); return res.end(); }
      if (p === '/not-found') { res.writeHead(404, { 'Content-Type': 'application/problem+json' }); return res.end('{"code":404}'); }
      if (p === '/compressed') { res.setHeader('Content-Type', 'application/json'); res.setHeader('Content-Encoding', 'gzip'); return res.end(gzipSync('{"code":200,"native":9007199254740993}')); }
      res.setHeader('Content-Type', 'application/json');
      if (req.url.includes('keywords=leak')) return res.end('{"cookie":"managed-secret"}');
      res.statusCode = p === '/native/test' ? 201 : 200;
      res.end(nativeBody);
    }).listen(0, '127.0.0.1');
    await once(mock, 'listening');
    mocks.push(mock);
  }
  const url = (i) => 'http://127.0.0.1:' + mocks[i].address().port;
  const c = loadConfig({
    MUSIC_KG_URL: url(0),
    MUSIC_WY_URL: url(1),
    MUSIC_KG_LITE_URL: url(2),
    COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32),
    CACHE_ENABLED: 'false',
  });
  const db = openDatabase(':memory:');
  const services = buildServices(c, db);
  const server = createApp(c, services, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + server.address().port;
  const base = root + '/api/v1';
  const request = (route, options) => fetch(base + route, options);
  try {
    for (const engine of ['kg', 'wy', 'kg-lite']) {
      const direct = '/' + engine, proxy = '/proxy/' + engine, platform = engine === 'wy' ? 'wy' : 'kg';
      const body = '{"keywords":"test","nativeExtra":9007199254740993}';
      const r = await request(direct + '/native/test?x=1&x=2&raw=a%20b', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: 'caller=own-value', Authorization: 'caller-auth', 'X-Custom': 'native' },
        body,
      });
      assert.equal(r.status, 201);
      assert.equal(await r.text(), nativeBody);
      const last = seen.at(-1);
      assert.equal(last.engine, engine);
      assert.equal(last.method, 'POST');
      assert.equal(last.url, '/native/test?x=1&x=2&raw=a%20b');
      assert.equal(last.body.toString(), body);
      assert.equal(last.headers.cookie, 'caller=own-value');
      assert.equal(last.headers.authorization, 'caller-auth');
      assert.equal(last.headers['x-custom'], 'native');
      assert.ok(last.headers['x-request-id'], 'X-Request-Id should be forwarded upstream');
      assert.equal(r.headers.get('x-native-header'), 'native');
      const cookies = r.headers.getSetCookie();
      assert.equal(cookies.length, 2);
      assert.ok(cookies.every((v) => v.includes('Path=/api/v1/' + engine + '/') && !/Domain=/i.test(v)));

      // 新一代简洁透传入口（原样返回，无包壳）
      const rawRes = await fetch(root + '/' + engine + '/native/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: 'caller=raw-direct' },
        body,
      });
      assert.equal(rawRes.status, 201);
      assert.equal(await rawRes.text(), nativeBody);

      const buf = Buffer.from([0, 1, 2, 255]);
      const binary = await request(direct + '/binary', { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: buf });
      assert.deepEqual(Buffer.from(await binary.arrayBuffer()), buf);
      const redirect = await request(direct + '/redirect', { redirect: 'manual' });
      assert.equal(redirect.status, 302);
      assert.equal(redirect.headers.get('location'), '/api/v1/' + engine + '/native/test?next=1');
      const missing = await request(direct + '/not-found');
      assert.equal(missing.status, 404);
      assert.equal(missing.headers.get('content-type'), 'application/problem+json');
      assert.deepEqual(await missing.json(), { code: 404 });
      const compressed = await request(direct + '/compressed');
      assert.equal(compressed.headers.get('content-encoding'), null);
      assert.match(await compressed.text(), /9007199254740993/);

      const saved = await request('/admin/credentials/' + platform + '?adapter=' + engine, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cookie: 'token=managed-secret' }),
      });
      assert.equal(saved.status, 200);

      // 托管代理：GET 非黑名单放行（无需白名单，额外参数也透传）
      const shared = await request(proxy + '/search?keywords=test&extra=1');
      assert.equal(shared.status, 200);
      assert.equal(seen.at(-1).headers.cookie, 'token=managed-secret');
      assert.equal(shared.headers.getSetCookie().length, 0);
      assert.equal(await shared.text(), nativeBody);

      // 托管代理：POST 无个人 Cookie 被只读策略拒绝 403
      const sharedPost = await request(proxy + '/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"keywords":"test"}' });
      assert.equal(sharedPost.status, 403);

      // 托管代理：带调用者个人 Cookie 放行且不注入托管凭据
      const caller = await request(proxy + '/native/test', { method: 'POST', headers: { Cookie: 'caller=own-value' }, body: 'x' });
      assert.equal(caller.status, 201);
      assert.equal(seen.at(-1).headers.cookie, 'caller=own-value');
      assert.equal(caller.headers.getSetCookie().length, 0);
      assert.equal(await caller.text(), nativeBody);

      const ownQuery = await request(proxy + '/search?keywords=test&cookie=caller%3Down');
      assert.equal(ownQuery.status, 200);
      assert.equal(seen.at(-1).headers.cookie, undefined);

      // 托管代理：敏感路径黑名单拦截
      assert.equal((await request(proxy + '/user/playlist')).status, 403);
      assert.equal((await request(proxy + '/login/cellphone')).status, 403);

      if (engine !== 'wy') {
        for (const path of ['/user/batch/union/vipinfo/v1','/youth/listen/level/rank','/youth/listen/rank','/youth/listen/rank/total','/youth/playhistory/get','/youth/playhistory/upload']) {
          const before = seen.length;
          assert.equal((await request(proxy + path)).status, 403);
          assert.equal((await request(direct + path)).status, 403);
          assert.equal(seen.length, before);
          const personal = await request(proxy + path, {headers:{'X-Music-Credential':'userid=123; token=fixture-personal'}});
          assert.equal(personal.status, 200);
          assert.equal(seen.at(-1).headers.cookie,'userid=123; token=fixture-personal');
          assert.equal(personal.headers.get('cache-control'), 'no-store');
        }
      }

      // 托管代理：响应泄露托管凭据时拦截 502
      assert.equal((await request(proxy + '/search?keywords=leak')).status, 502);

      services.logger.flush();
      assert.ok(db.prepare('SELECT COUNT(*) AS n FROM gateway_logs WHERE service=?').get(engine).n > 0);
    }
    const before = seen.length;
    assert.equal((await request('/wy/api?uri=/api/example')).status, 403);
    assert.equal((await request('/wy/%61pi')).status, 403);
    assert.equal(seen.length, before);
    console.log('JS generic proxy smoke passed: native responses, trace id, policy blacklist, leak guard, logs');
  } finally {
    services.logger.stop();
    await new Promise((r) => server.close(r));
    db.close();
    await Promise.all(mocks.map((m) => new Promise((r) => m.close(r))));
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
