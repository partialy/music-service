const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { MemoryLruCache } = require('../dist/gateway/cache/memory-lru');

async function testLruEviction() {
  let clock = 1_000_000;
  const cache = new MemoryLruCache(2, 2048, () => clock);
  assert.equal(cache.set('k1', { status: 200, contentType: 'application/json', body: Buffer.from('{"a":1}'), service: 'wy', path: '/search' }, 60), true);
  assert.equal(cache.set('k2', { status: 200, contentType: 'application/json', body: Buffer.from('{"a":2}'), service: 'wy', path: '/search' }, 60), true);
  assert.ok(cache.get('k1'));
  assert.equal(cache.set('k3', { status: 200, contentType: 'application/json', body: Buffer.from('{"a":3}'), service: 'kg', path: '/top/song' }, 60), true);
  assert.equal(cache.get('k2'), null);
  assert.ok(cache.get('k1'));
  assert.ok(cache.get('k3'));
  assert.equal(cache.stats().evictions, 1);
  clock += 61_000;
  assert.equal(cache.get('k1'), null);
  cache.set('k4', { status: 200, contentType: 'application/json', body: Buffer.from('{"ok":1}'), service: 'wy', path: '/search' }, 60);
  cache.set('k5', { status: 200, contentType: 'application/json', body: Buffer.from('{"ok":2}'), service: 'kg', path: '/search' }, 60);
  assert.equal(cache.purge({ service: 'wy' }), 1);
  assert.equal(cache.get('k4'), null);
  assert.ok(cache.get('k5'));
}

async function main() {
  await testLruEviction();

  let upstreamCalls = 0;
  let shouldFail = false;
  const mockWy = http.createServer(async (req, res) => {
    upstreamCalls++;
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/') return res.end('{}');
    if (req.url.startsWith('/diagnostic-post')) {
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      const body = Buffer.concat(parts).toString('utf8');
      res.statusCode = 400;
      res.write('{"code":400,');
      return res.end('"echo":' + JSON.stringify(body) + '}');
    }
    if (shouldFail) {
      res.statusCode = 502;
      return res.end('{"code":502}');
    }
    if (req.url.startsWith('/slow')) {
      await new Promise((r) => setTimeout(r, 80));
      return res.end(JSON.stringify({ code: 200, call: upstreamCalls }));
    }
    if (req.url.includes('keywords=bizerr')) {
      return res.end(JSON.stringify({ code: 400, msg: 'rate limited' }));
    }
    res.end(JSON.stringify({ code: 200, call: upstreamCalls, cookie: req.headers.cookie || null }));
  }).listen(0, '127.0.0.1');
  await once(mockWy, 'listening');

  const tmpAdminDir = fs.mkdtempSync(path.join(os.tmpdir(), 'music-admin-embed-'));
  fs.writeFileSync(path.join(tmpAdminDir, 'index.html'), '<!doctype html><html><body>ADMIN_OK</body></html>');

  const hostA = 'https://' + 'host-a.test';
  const hostB = 'https://' + 'host-b.test';
  const evilHost = 'https://' + 'evil.test';

  const config = loadConfig({
    MUSIC_WY_URL: 'http://127.0.0.1:' + mockWy.address().port,
    COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32),
    ADMIN_DIR: tmpAdminDir,
    ADMIN_EMBED_ALLOW_ORIGINS: JSON.stringify([hostA, hostB]),
    ADMIN_EMBED_ALLOW_DIRECT: 'false',
    CACHE_ENABLED: 'true',
  });
  const db = openDatabase(':memory:');
  const services = buildServices(config, db);
  const server = createApp(config, services, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const root = 'http://127.0.0.1:' + server.address().port;

  try {
    // 1. Iframe 白名单守卫：浏览器顶层直接打开返回 403
    const directDoc = await fetch(root + '/', { headers: { 'Sec-Fetch-Dest': 'document' } });
    assert.equal(directDoc.status, 403);
    assert.ok(directDoc.headers.get('content-security-policy').includes(`frame-ancestors ${hostA} ${hostB}`));
    assert.equal(directDoc.headers.get('x-frame-options'), null);

    // 非白名单 iframe 来源返回 403
    const evilIframe = await fetch(root + '/', {
      headers: { 'Sec-Fetch-Dest': 'iframe', Referer: evilHost + '/page' },
    });
    assert.equal(evilIframe.status, 403);

    // 白名单数组内 iframe 来源放行 200
    const okIframe = await fetch(root + '/', {
      headers: { 'Sec-Fetch-Dest': 'iframe', Referer: hostB + '/panel' },
    });
    assert.equal(okIframe.status, 200);
    assert.match(await okIframe.text(), /ADMIN_OK/);

    // embed-config 接口返回白名单数组
    const embedCfg = await (await fetch(root + '/api/v1/admin/embed-config')).json();
    assert.deepEqual(embedCfg.data.allowOrigins, [hostA, hostB]);

    // 2. /wy 与 /api/v1/wy 共享原生响应缓存，查询参数顺序归一化
    const r1 = await fetch(root + '/wy/search?b=2&keywords=jay&a=1&timestamp=111');
    assert.equal(r1.status, 200);
    assert.equal(r1.headers.get('x-cache'), 'MISS');
    const b1 = await r1.json();
    assert.equal(b1.code, 200);
    const callAfterFirst = upstreamCalls;

    const r2 = await fetch(root + '/api/v1/wy/search?a=1&keywords=jay&b=2&timestamp=999');
    assert.equal(r2.status, 200);
    assert.equal(r2.headers.get('x-cache'), 'HIT');
    assert.deepEqual(await r2.json(), b1);
    assert.equal(upstreamCalls, callAfterFirst, 'V1 request must reuse raw passthrough cache');

    // 3. 携带私有 Cookie 强制 BYPASS，绝不命中也不污染共享缓存
    const priv = await fetch(root + '/wy/search?a=1&keywords=jay&b=2', { headers: { Cookie: 'MUSIC_U=private-user' } });
    assert.equal(priv.status, 200);
    assert.equal(priv.headers.get('x-cache'), 'BYPASS');
    const privBody = await priv.json();
    assert.equal(privBody.cookie, 'MUSIC_U=private-user');
    assert.equal(upstreamCalls, callAfterFirst + 1);

    // 4. 上游业务错误（HTTP 200 但 code != 200）不得写入缓存
    const err1 = await fetch(root + '/wy/search?keywords=bizerr');
    assert.equal(err1.headers.get('x-cache'), 'MISS');
    const errCalls = upstreamCalls;
    const err2 = await fetch(root + '/wy/search?keywords=bizerr');
    assert.equal(err2.headers.get('x-cache'), 'MISS');
    assert.equal(upstreamCalls, errCalls + 1, 'Business error payload must not be cached');

    // 5. Singleflight 并发折叠：8 个并发请求只回源 1 次
    const beforeSlow = upstreamCalls;
    const batch = await Promise.all(
      Array.from({ length: 8 }, () => fetch(root + '/wy/slow?k=hot').then((r) => r.json())),
    );
    assert.equal(upstreamCalls, beforeSlow + 1, 'Concurrent identical requests must collapse to 1 upstream call');
    assert.ok(batch.every((item) => item.call === batch[0].call));

    // 6. 管理接口查看缓存统计 + 按服务清理
    const statsRes = await (await fetch(root + '/api/v1/admin/cache/stats')).json();
    assert.ok(statsRes.data.entries >= 2);
    assert.ok(statsRes.data.hits >= 1);
    const purgeRes = await (await fetch(root + '/api/v1/admin/cache/purge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ service: 'wy' }),
    })).json();
    assert.ok(purgeRes.data.removed >= 2);
    assert.equal(purgeRes.data.stats.entries, 0);

    // 7. 熔断器：连续 10 次 5xx 触发熔断，第 11 次被快速拒绝 503 且不打上游，支持手动重置
    shouldFail = true;
    for (let i = 0; i < 10; i++) {
      await fetch(root + '/wy/search?keywords=trip' + i);
    }
    const callsWhenOpen = upstreamCalls;
    const tripped = await fetch(root + '/wy/search?keywords=blocked');
    assert.equal(tripped.status, 503);
    assert.equal(upstreamCalls, callsWhenOpen, 'Open circuit breaker must reject without calling upstream');

    const resetRes = await fetch(root + '/api/v1/admin/services/wy/circuit/reset', { method: 'POST' });
    assert.equal(resetRes.status, 200);
    shouldFail = false;
    const recovered = await fetch(root + '/wy/search?keywords=recovered');
    assert.equal(recovered.status, 200);

    const cookie = 'MUSIC_U=fixture-cookie-for-error-detail';
    const params = '?offset=0&limit=101&token=fixture-query';
    const failed = await fetch(root + '/api/v1/wy/user/favorite/songs' + params, {
      headers: { 'X-Music-Credential': cookie },
    });
    assert.equal(failed.status, 400);
    const rawError = await failed.text();
    assert.match(rawError, /分页参数无效/);

    const summary = await (await fetch(root + '/api/v1/admin/gateway/logs')).json();
    const row = summary.data.list.find((item) => item.req_id === failed.headers.get('x-request-id'));
    assert.equal(row.has_detail, 1);
    assert.equal(row.path, '/user/favorite/songs');
    assert.equal(JSON.stringify(summary).includes('fixture-cookie-for-error-detail'), false);
    assert.equal(JSON.stringify(summary).includes('fixture-query'), false);
    assert.equal(summary.data.list.find((item) => item.req_id === recovered.headers.get('x-request-id')).has_detail, 0);

    const byReqId = await (await fetch(root + '/api/v1/admin/gateway/logs?reqId=' + encodeURIComponent(row.req_id.slice(0, 8)))).json();
    assert.equal(byReqId.data.total, 1);
    assert.equal(byReqId.data.list[0].req_id, row.req_id);

    const readDetail = (id) => fetch(root + '/api/v1/admin/gateway/logs/' + id + '/detail');
    const detailRes = await readDetail(row.id);
    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.headers.get('cache-control'), 'no-store');
    const { data } = await detailRes.json();
    assert.equal(data.request.url, '/api/v1/wy/user/favorite/songs' + params);
    assert.ok(data.request.headers.includes(cookie));
    assert.equal(data.response.status, 400);
    assert.equal(data.response.body.content, rawError);
    const stored = db.prepare('SELECT detail FROM gateway_error_details WHERE log_id = ?').get(row.id).detail;
    assert.equal(typeof stored, 'string');
    assert.equal(JSON.parse(stored).response.body.content, rawError);

    const postContent = '{"hello":"streaming request"}';
    const streamed = await fetch(root + '/wy/diagnostic-post', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: postContent,
    });
    assert.equal(streamed.status, 400);
    const streamedContent = await streamed.text();
    const recent = await (await fetch(root + '/api/v1/admin/gateway/logs')).json();
    const streamedId = recent.data.list.find((item) => item.req_id === streamed.headers.get('x-request-id')).id;
    const streamDetail = await (await readDetail(streamedId)).json();
    assert.equal(streamDetail.data.request.body.content, postContent);
    assert.equal(streamDetail.data.request.body.complete, true);
    assert.equal(streamDetail.data.response.body.content, streamedContent);

    const cleared = await fetch(root + '/api/v1/admin/gateway/logs', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode: 'all' }),
    });
    assert.equal(cleared.status, 200);
    assert.equal(db.prepare('SELECT COUNT(*) AS count FROM gateway_error_details').get().count, 0);
    assert.equal((await readDetail(row.id)).status, 404);

    console.log('Gateway smoke passed: LRU eviction, shared cache, singleflight, private bypass, biz-error guard, circuit breaker, iframe guard');
  } finally {
    services.logger.stop();
    await new Promise((r) => server.close(r));
    db.close();
    await new Promise((r) => mockWy.close(r));
    fs.rmSync(tmpAdminDir, { recursive: true, force: true });
  }
}

main().catch((err) => { console.error(err); process.exitCode = 1; });
