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
    const chunks = []; for await (const c of req) chunks.push(c);
    const data = JSON.parse(Buffer.concat(chunks)); seen.push(data);
    if (data.params.keyword === 'fail') { res.statusCode = 502; return res.end('{"kind":"upstream","message":"failure"}'); }
    if (data.params.keyword === 'leak') return res.end(JSON.stringify({ cookie: data.credential }));
    if (data.action === 'song.url') return res.end('"https://example.com/audio"');
    res.end('[{"id":"186016","size":9007199254740993,"extra":{"x":"native"}}]');
  }).listen(0, '127.0.0.1');
  await once(mock, 'listening');
  const config = loadConfig({ MUSIC_GO_URL: 'http://127.0.0.1:' + mock.address().port,
    MUSIC_GO_TOKEN: 'mock-engine-secret', COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32) });
  const db = openDatabase(':memory:');
  const server = createApp(config, buildServices(config, db), db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  const request = (path, options) => fetch(url + path, options);
  const post = (body, headers = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await (await request('/lib/platform/list')).json()).data[0].platform, 'wy');
    const first = await request('/lib/song/search?platform=netease&keyword=music', { headers: { 'X-Music-Credential': 'direct=own-secret' } });
    assert.equal(first.status, 200); assert.match(await first.text(), /9007199254740993/);
    assert.equal(seen.at(-1).platform, 'wy'); assert.equal(seen.at(-1).credential, 'direct=own-secret');
    const song = { id: '186016', source: 'netease', extra: { x: 'native' } };
    const audio = await request('/lib/song/url', post({ platform: 'wy', song }));
    assert.equal((await audio.json()).data, 'https://example.com/audio'); assert.deepEqual(seen.at(-1).params.song, song);
    assert.equal((await request('/lib/song/search?platform=wy&keyword=fail')).status, 502);
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=x')).status, 503);
    assert.equal((await request('/admin/credentials/wy', { ...post({ cookie: 'managed=managed-secret' }), method: 'PUT' })).status, 200);
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=x', { headers: { 'X-Music-Credential': 'direct=ignored' } })).status, 200);
    assert.equal(seen.at(-1).credential, 'managed=managed-secret');
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=leak')).status, 502);
    assert.equal((await request('/proxy/lib/playlist/user?platform=wy')).status, 404);
    assert.equal((await request('/admin/music/login/create', post({ platform: 'wy' }))).status, 403);
    const docs = new ApiDocsService().getCatalog().groups.flatMap(g=>g.endpoints);
    for (const a of actions) {
      assert.ok(docs.some(d=>d.path==='/api/v1/lib'+a.path&&d.method===a.method), a.path);
      assert.equal(docs.some(d=>d.path==='/api/v1/proxy/lib'+a.path&&d.method===a.method), a.proxy, a.path);
    }
    assert.ok(docs.some(d=>d.path==='/api/v1/admin/music/login/create'));
    console.log('Go bridge mock smoke passed: raw JSON, credentials, docs, errors');
  } finally {
    await new Promise(resolve => server.close(resolve));
    db.close();
    await new Promise(resolve => mock.close(resolve));
  }
}
main().catch(e => { console.error(e); process.exitCode = 1; });