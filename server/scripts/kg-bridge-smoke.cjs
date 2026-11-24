const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { ApiDocsService } = require('../dist/services/api-docs.service');
const { kgActions } = require('../dist/modules/music/kg-actions');

async function main() {
  const seen = [];
  const mock = http.createServer((req, res) => {
    seen.push({url: req.url, cookie: req.headers.cookie});
    res.setHeader('Content-Type','application/json');
    res.setHeader('Set-Cookie','token=mock-leak-secret; Path=/');
    if (req.url === '/') return res.end('{}');
    if (req.url.includes('keywords=fail')) return res.end('{"status":0,"error_code":152}');
    if (req.url.includes('keywords=leak')) return res.end('{"token":"mock-leak-secret"}');
    res.end('{"status":1,"data":{"id":9007199254740993}}');
  }).listen(0,'127.0.0.1');
  await once(mock,'listening');
  const config = loadConfig({ MUSIC_KG_URL: 'http://127.0.0.1:'+mock.address().port,
    COOKIE_ENCRYPTION_KEY:'ab'.repeat(32), MUSIC_GO_TOKEN:'mock-go-token-12345' });
  const db = openDatabase(':memory:');
  const server = createApp(config,buildServices(config,db),db).listen(0,'127.0.0.1');
  await once(server,'listening');
  const base = 'http://127.0.0.1:'+server.address().port+'/api/v1';
  const request = (route,opts) => fetch(base+route,opts);
  const save = (adapter,cookie) => request('/admin/credentials/kg?adapter='+adapter,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cookie})});
  try {
    const r = await request('/kg/search?keywords=music&type=song',{headers:{'X-Music-Credential':'token=direct-secret-123'}});
    assert.equal(r.status,200); assert.match(await r.text(),/9007199254740993/);
    assert.equal(r.headers.get('set-cookie'),null); assert.equal(seen.at(-1).cookie,'token=direct-secret-123');
    assert.equal((await request('/kg/search?keywords=music&cookie=secret')).status,400);
    assert.equal((await request('/kg/search?keywords=music&pagesize=1000')).status,400);
    assert.equal((await request('/kg/login')).status,404);
    assert.equal((await request('/kg/song/url?hash=test')).status,400);
    assert.equal((await request('/proxy/kg/song/url?hash=test')).status,404);
    assert.equal((await save('lib','token=go-only-secret')).status,200);
    assert.equal((await request('/proxy/kg/search?keywords=music')).status,503);
    assert.equal((await save('kg','token=kg-only-secret')).status,200);
    assert.equal((await request('/proxy/kg/search?keywords=music',{headers:{'X-Music-Credential':'token=ignored-secret'}})).status,200);
    assert.equal(seen.at(-1).cookie,'token=kg-only-secret');
    assert.equal((await request('/proxy/kg/search?keywords=leak')).status,502);
    const fail=await (await request('/kg/search?keywords=fail')).json();assert.equal(fail.data.error_code,152);
    const health=await (await request('/admin/music/engine/kg')).json();assert.equal(health.data.available,true);
    assert.equal((await request('/admin/credentials/kg/test?adapter=kg',{method:'POST'})).status,200);
    const docs = new ApiDocsService().getCatalog().groups.flatMap(g=>g.endpoints);
    for (const a of kgActions) {
      assert.ok(docs.some(d=>d.path==='/api/v1/kg'+a.path&&d.method==='GET'),a.path);
      assert.equal(docs.some(d=>d.path==='/api/v1/proxy/kg'+a.path&&d.method==='GET'),a.proxy,a.path);
    }
    assert.ok(docs.some(d=>d.path==='/api/v1/admin/music/engine/kg'));
    assert.ok(db.prepare("SELECT COUNT(*) AS n FROM request_logs WHERE module='kg'").get().n>0);
    console.log('KG bridge smoke passed: '+kgActions.length+' routes, native data, credentials, docs, logs');
  } finally { await new Promise(resolve=>server.close(resolve));db.close();await new Promise(resolve=>mock.close(resolve)); }
}
main().catch(error=>{console.error(error);process.exitCode=1});