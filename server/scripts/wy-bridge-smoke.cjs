const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { ApiDocsService } = require('../dist/services/api-docs.service');
const { wyActions } = require('../dist/modules/music/wy-actions');

async function main() {
  const seen = [];
  const mock = http.createServer((req, res) => {
    seen.push({url: req.url, cookie: req.headers.cookie});
    res.setHeader('Content-Type','application/json');
    res.setHeader('Set-Cookie','token=mock-leak-secret; Path=/');
    if (req.url === '/') return res.end('{}');
    if (req.url.includes('keywords=fail')) return res.end('{"code":400,"message":"failed"}');
    if (req.url.includes('keywords=leak')) return res.end('{"token":"mock-leak-secret"}');
    res.end('{"code":200,"data":{"id":9007199254740993}}');
  }).listen(0,'127.0.0.1');
  await once(mock,'listening');
  const config = loadConfig({ MUSIC_WY_URL: 'http://127.0.0.1:'+mock.address().port,
    COOKIE_ENCRYPTION_KEY:'ab'.repeat(32), MUSIC_GO_TOKEN:'mock-go-token-12345' });
  const db = openDatabase(':memory:');
  const server = createApp(config,buildServices(config,db),db).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port+'/api/v1';
  const request = (route,opts) => fetch(base+route,opts);
  const save = (adapter,cookie) => request('/admin/credentials/wy?adapter='+adapter,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cookie})});
  try {
    const r = await request('/wy/search?keywords=music&type=1',{headers:{'X-Music-Credential':'token=direct-secret-123'}});
    assert.equal(r.status,200); assert.match(await r.text(),/9007199254740993/);
    assert.match(r.headers.get('set-cookie'), /Path=\/api\/v1\/wy\//); assert.equal(seen.at(-1).cookie,'token=direct-secret-123');
    assert.equal((await request('/wy/search?keywords=music&cookie=secret')).status,200);
    assert.equal((await request('/wy/search?keywords=music&limit=1000')).status,200);
    assert.equal((await request('/wy/login')).status,200);
    assert.equal((await request('/wy/song/url?id=186016')).status,200);
    assert.equal((await request('/proxy/wy/song/url?id=186016')).status,200);
    assert.equal((await save('lib','token=go-only-secret')).status,200);
    assert.equal((await request('/proxy/wy/search?keywords=music')).status,503);
    assert.equal((await save('wy','token=wy-only-secret')).status,200);
    assert.equal((await request('/proxy/wy/search?keywords=music',{headers:{'X-Music-Credential':'token=ignored-secret'}})).status,200);
    assert.equal(seen.at(-1).cookie,'token=ignored-secret');
    assert.equal((await request('/proxy/wy/search?keywords=leak')).status,502);
    const fail=await (await request('/wy/search?keywords=fail')).json();assert.equal(fail.data.code,400);
    const health=await (await request('/admin/music/engine/wy')).json();assert.equal(health.data.available,true);
    assert.equal((await request('/admin/credentials/wy/test?adapter=wy',{method:'POST'})).status,200);
    const docs = new ApiDocsService().getCatalog().groups.flatMap(g=>g.endpoints);
    for (const a of wyActions) {
      assert.ok(docs.some(d=>d.path==='/api/v1/wy'+a.path&&d.method==='GET'),a.path);
      assert.equal(docs.some(d=>d.path==='/api/v1/proxy/wy'+a.path&&d.method==='GET'),a.proxy,a.path);
    }
    assert.ok(docs.some(d=>d.path==='/api/v1/admin/music/engine/wy'));
    assert.ok(db.prepare("SELECT COUNT(*) AS n FROM request_logs WHERE module='wy'").get().n>0);
    console.log('WY bridge smoke passed: '+wyActions.length+' routes, native data, credentials, docs, logs');
  } finally { await new Promise(resolve=>server.close(resolve));db.close();await new Promise(resolve=>mock.close(resolve)); }
}
main().catch(error=>{console.error(error);process.exitCode=1});