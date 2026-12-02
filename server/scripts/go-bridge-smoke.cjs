const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { ApiDocsService } = require('../dist/services/api-docs.service');
const { actions } = require('../dist/modules/music/actions');

async function main() {
  const seen = [];
  const mock = http.createServer(async (req, res) => {
    assert.equal(req.headers.authorization, 'Bearer mock-engine-secret');
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/platforms') return res.end('[{"platform":"wy","source":"netease","actions":["song.search"]}]');
    if (req.url === '/healthz') return res.end('{"status":"ok"}');
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const data = JSON.parse(Buffer.concat(chunks));
    seen.push(data);
    res.setHeader('Set-Cookie', ['first=one; Domain=music.163.com; Path=/; HttpOnly', 'second=two; Path=/']);
    if (data.params.keyword === 'fail') { res.statusCode = 502; return res.end('{"kind":"upstream","message":"failure"}'); }
    if (data.params.keyword === 'leak') return res.end(JSON.stringify({ cookie: data.credential }));
    if (data.action === 'song.url') return res.end('"https://example.com/audio"');
    res.end('[{"id":"186016","size":9007199254740993,"extra":{"x":"native"}}]');
  }).listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const config = loadConfig({
    MUSIC_GO_URL: 'http://127.0.0.1:' + mock.address().port,
    MUSIC_GO_TOKEN: 'mock-engine-secret',
    COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32),
    CACHE_ENABLED: 'false',
  });
  const db = openDatabase(':memory:');
  const services = buildServices(config, db);
  const server = createApp(config, services, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  const request = (path, options) => fetch(url + path, options);
  const post = (body, headers = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await (await request('/lib/platform/list')).json()).data[0].platform, 'wy');
    const first = await request('/lib/song/search?platform=netease&keyword=music', { headers: { 'X-Music-Credential': 'direct=own-secret' } });
    assert.equal(first.status, 200);
    assert.match(await first.text(), /9007199254740993/);
    assert.equal(first.headers.getSetCookie().length, 2);
    assert.ok(first.headers.getSetCookie().every((c) => c.includes('Path=/api/v1/lib/') && !c.includes('Domain=')));
    assert.equal(seen.at(-1).capture_cookies, true);
    assert.equal(seen.at(-1).platform, 'wy');
    assert.equal(seen.at(-1).credential, 'direct=own-secret');
    const song = { id: '186016', source: 'netease', extra: { x: 'native' } };
    const audio = await request('/lib/song/url', post({ platform: 'wy', song }));
    assert.equal((await audio.json()).data, 'https://example.com/audio');
    assert.deepEqual(seen.at(-1).params.song, song);
    const failed = await request('/lib/song/search?platform=wy&keyword=fail');
    assert.equal(failed.status, 502);
    assert.equal(failed.headers.getSetCookie().length, 2);
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=x')).status, 503);
    assert.equal((await request('/admin/credentials/wy', { ...post({ cookie: 'managed=managed-secret' }), method: 'PUT' })).status, 200);
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=x', { headers: { 'X-Music-Credential': 'direct=ignored' } })).status, 200);
    assert.equal(seen.at(-1).credential, 'direct=ignored');
    const managed = await request('/proxy/lib/song/search?platform=wy&keyword=x');
    assert.equal(managed.status, 200);
    assert.equal(managed.headers.getSetCookie().length, 0);
    assert.equal(seen.at(-1).credential, 'managed=managed-secret');
    assert.equal(seen.at(-1).capture_cookies, undefined);
    const own = await request('/proxy/lib/song/search?platform=wy&keyword=x', { headers: { Cookie: 'caller=own' } });
    assert.equal(own.status, 200);
    assert.equal(own.headers.getSetCookie().length, 0);
    assert.equal(seen.at(-1).credential, 'caller=own');
    assert.equal((await request('/admin/credentials/lib-kg', { ...post({ cookie: 'kg=go-kg-secret' }), method: 'PUT' })).status, 200);
    assert.equal((await request('/admin/credentials/kg?adapter=kg', { ...post({ cookie: 'kg=js-kg-secret' }), method: 'PUT' })).status, 200);
    assert.equal((await request('/admin/credentials/kg-lite', { ...post({ cookie: 'kg=lite-secret' }), method: 'PUT' })).status, 200);
    assert.equal((await request('/proxy/lib/song/search?platform=kugou&keyword=x')).status, 200);
    assert.equal(seen.at(-1).credential, 'kg=go-kg-secret');
    assert.equal((await request('/proxy/lib/song/search?platform=qq&keyword=x', { headers: { Cookie: 'qq=own' } })).status, 200);
    assert.equal(seen.at(-1).credential, 'qq=own');
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=leak')).status, 502);
    assert.equal((await request('/proxy/lib/playlist/user?platform=wy')).status, 404);
    const docs = new ApiDocsService().getCatalog().groups.flatMap((g) => g.endpoints);
    for (const a of actions) {
      assert.ok(docs.some((d) => d.path === '/api/v1/lib' + a.path && d.method === a.method), a.path);
      assert.equal(docs.some((d) => d.path === '/api/v1/proxy/lib' + a.path && d.method === a.method), a.proxy, a.path);
    }
    console.log('Go bridge mock smoke passed: raw JSON, credentials, docs, errors');
  } finally {
    services.logger.stop();
    await new Promise((resolve) => server.close(resolve));
    db.close();
    await new Promise((resolve) => mock.close(resolve));
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
