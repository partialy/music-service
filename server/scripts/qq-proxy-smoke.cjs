const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { CredentialStore } = require('../dist/modules/platform-credentials/store');
const { normalizeQqCredential } = require('../dist/gateway/security/qq-credential');
const { classifyCacheTier, isCacheablePayload } = require('../dist/gateway/cache/rules');

async function main() {
  const raw = 'uin=o001234567890123456789; qm_keyst=synthetic-key-A; login_type=1';
  const normalized = 'musicid=1234567890123456789; musickey=synthetic-key-A; str_musicid=1234567890123456789';
  assert.equal(normalizeQqCredential(raw, true), normalized);
  assert.equal(normalizeQqCredential(normalized, true), normalized);
  assert.equal(normalizeQqCredential('uin=123; wxuin=987; qm_keyst=demo; login_type=2', true), 'musicid=987; musickey=demo; str_musicid=987');
  assert.throws(() => normalizeQqCredential('musicid=123; musickey=test; uin=456', true));
  assert.throws(() => normalizeQqCredential('musicid=123', true));
  assert.throws(() => normalizeQqCredential('uin=123; qm_keyst=a; uin=456', true));
  assert.equal(normalizeQqCredential('unrelated_session=abc'), '');
  assert.equal(classifyCacheTier('GET', '/song/abc/url', 'anonymous', false, 'qq'), 'bypass');
  assert.equal(classifyCacheTier('GET', '/search/search_by_type', 'managed', false, 'qq'), 'bypass');
  assert.equal(isCacheablePayload('qq', 200, 'application/json', Buffer.from('{"code":-1,"data":null}')), false);
  const calls = [];
  let expiryResponse = {code:0,msg:"ok",data:{expired:false}};
  const mock = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    calls.push({ url: req.url, method: req.method, cookie: req.headers.cookie, auth: req.headers.authorization, body: Buffer.concat(chunks).toString() });
    res.setHeader('Content-Type', 'application/json');
    const path = new URL(req.url, 'http://localhost').pathname;
    if (path === '/login/qrcode/qq/status' || path === '/login/phone/authcode' || path === '/login/phone/authorize') {
      const query = new URL(req.url, 'http://localhost').searchParams;
      const allowed = path.endsWith('/status') ? ['identifier'] : path.endsWith('/authcode') ? ['phone','country_code'] : ['phone','auth_code'];
      if ([...query.keys()].some(k => !allowed.includes(k))) { res.statusCode=422; return res.end('{}'); }
      return res.end(JSON.stringify({code:0,data:Object.fromEntries(query)}));
    }
    if (path === '/search/search_by_type' && req.url.includes('bypass-test')) {
      await new Promise(r=>setTimeout(r,30));
      return res.end(JSON.stringify({code:0,data:{count:calls.length}}));
    }
    if (path === '/openapi.json') return res.end('{"openapi":"3.1.0","info":{"title":"QQ","version":"0.9.1"},"paths":{"/user/get_vip_info":{"get":{}}}}');
    if (path === '/login/check_expired') return res.end(JSON.stringify(expiryResponse));
    if (path === '/song/query_song') return res.end('{"code":0,"data":{"tracks":[{"id":123,"mid":"abc","file":{"size_128mp3":100,"size_flac":0}}]}}');
    if (path === '/user/1234567890123456789/created_songlists') return res.end('{"code":0,"data":{"playlists":[{"id":987,"dirid":201,"uin":1234567890123456789}]}}');
    if (path === '/songlist/987/detail') return res.end('{"code":0,"data":{"info":{"creator":{"musicid":1234567890123456789,"encrypt_uin":"enc"}}}}');
    if (path === '/user/enc/fav/songs') return res.end('{"code":0,"data":{"songs":[{"mid":"abc","name":"demo","interval":30}],"total":1}}');
    if (path === '/user/get_vip_info') return res.end('{"code":0,"msg":"ok","data":{"svip":1}}');
    if (path === '/fail') {res.statusCode=422; return res.end('{"code":-1,"msg":"bad","data":null}');}
    if (path === '/cookie-test') {res.setHeader('Set-Cookie',['a=1; Path=/','b=2; Path=/']); return res.end('{"code":0,"data":{}}');}
    if (path === '/search/search_by_type' && req.url.includes('error')) return res.end('{"code":-1,"msg":"fail","data":null}');
    if (path === '/search/search_by_type' && req.url.includes('leak')) return res.end('{"code":0,"data":{"musickey":"synthetic-key-A"}}');
    res.end('{"code":0,"msg":"ok","data":{"count":1}}');
  }).listen(0,'127.0.0.1');
  await once(mock,'listening');
  const config = loadConfig({ MUSIC_QQ_URL: 'http://127.0.0.1:'+mock.address().port, COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32), CACHE_ENABLED: 'true' });
  const db = openDatabase(':memory:');
  const creds = new CredentialStore(db,config.cookieKey);
  creds.save('qq','qq',raw);
  const svc = buildServices(config,db);
  const server = createApp(config,svc,db).listen(0,'127.0.0.1');
  await once(server,'listening');
  const root = 'http://127.0.0.1:'+server.address().port;
  try {
    for(const p of ['/qq','/api/v1/qq','/proxy/qq','/api/v1/proxy/qq']){
      const res=await fetch(root+p+'/user/get_vip_info',{headers:{Cookie:raw}});
      assert.equal(res.status,200);
      assert.deepEqual(await res.json(),{code:0,msg:'ok',data:{svip:1}});
      assert.equal(calls.at(-1).cookie,normalized);
      assert.equal(res.headers.get('x-cache'),'BYPASS');
    }
    const qualityUrl=root+'/api/v1/qq/song/quality?mid=abc';
    const beforeQuality=calls.length;
    const quality=await (await fetch(qualityUrl)).json();
    assert.equal(quality.code,0);
    assert.equal(quality.data.qualities.find(x=>x.quality==='standard').exists,true);
    assert.equal(quality.data.qualities.find(x=>x.quality==='lossless').exists,false);
    assert.deepEqual(await (await fetch(qualityUrl)).json(),quality);
    assert.equal(calls.length,beforeQuality+1);
    await fetch(qualityUrl,{headers:{'X-Music-Credential':raw}});
    assert.equal(calls.length,beforeQuality+2);
    const favoriteUrl=root+'/api/v1/proxy/qq/user/favorite/songs?offset=0&limit=2';
    const beforeFavorite=calls.length;
    assert.equal((await fetch(favoriteUrl)).status,401);
    assert.equal(calls.length,beforeFavorite);
    for(let i=0;i<2;i++) {
      const r=await fetch(favoriteUrl,{headers:{'X-Music-Credential':raw}});
      assert.equal(r.status,200);
      assert.equal(r.headers.get('cache-control'),'private, no-store');
      const favorite=await r.json();
      assert.equal(favorite.data.list[0].id,'abc');
      assert.equal(favorite.data.total,1);
      assert.equal(favorite.data.hasMore,false);
    }
    assert.equal(calls.length,beforeFavorite+8);
    const exp = await fetch(root+'/qq/login/check_expired',{headers:{'X-Music-Credential':raw, Cookie:'musicid=42; musickey=other',Authorization:'Bearer internal'}});
    assert.deepEqual(await exp.json(),{code:0,msg:'ok',data:{expired:false}});
    assert.equal(calls.at(-1).cookie,normalized);assert.equal(calls.at(-1).auth,undefined);
    for (const p of ['/proxy/qq/user/get_vip_info','/api/v1/proxy/qq/songlist/create','/proxy/qq/login/check_expired']){
      const n=calls.length;assert.equal((await fetch(root+p)).status,403);assert.equal(calls.length,n);
    }
    assert.equal((await fetch(root+'/qq/user/get_vip_info')).status,400);
    assert.equal((await fetch(root+'/qq/search/search_by_type?musickey=secret')).status,400);
    const managed = await fetch(root+'/proxy/qq/search/search_by_type?keyword=hello');
    assert.equal(managed.status,200);assert.equal(calls.at(-1).cookie,normalized);assert.equal(managed.headers.get('x-cache'),'BYPASS');
    assert.equal((await fetch(root+'/proxy/qq/search/search_by_type?keyword=leak')).status,502);
    for (const prefix of ['/qq','/api/v1/qq']) {
      for (const [path, method, query, expected] of [
        ['/login/qrcode/qq/status','GET','identifier=a%2Bb%20c&timestamp=1&T=2&t=3',{identifier:'a+b c'}],
        ['/login/phone/authcode','POST','phone=13800000000&country_code=86&T=1',{phone:'13800000000',country_code:'86'}],
        ['/login/phone/authorize','POST','phone=13800000000&auth_code=001234&timestamp=1',{phone:'13800000000',auth_code:'001234'}],
      ]) {
        const r=await fetch(root+prefix+path+'?'+query,{method,headers:{'X-ApiCache-Bypass':'1'}});
        assert.equal(r.status,200); assert.equal(r.headers.get('x-cache'),'BYPASS');
        assert.deepEqual((await r.json()).data,expected);
      }
    }
    const bypassUrl=root+'/qq/search/search_by_type?keyword=bypass-test';
    const initial=await fetch(bypassUrl); assert.equal(initial.headers.get('x-cache'),'MISS'); const saved=await initial.json();
    const n=calls.length;
    for(const [suffix,headers] of [['',{'X-ApiCache-Bypass':'1'}],['&timestamp=1',{}],['&T=2',{}],['&t=3',{}]]) {
      const r=await fetch(bypassUrl+suffix,{headers}); assert.equal(r.headers.get('x-cache'),'BYPASS'); assert.notDeepEqual(await r.json(),saved);
      assert.equal(calls.at(-1).url,'/search/search_by_type?keyword=bypass-test');
    }
    assert.equal(calls.length,n+4);
    const hit=await fetch(bypassUrl); assert.equal(hit.headers.get('x-cache'),'HIT'); assert.deepEqual(await hit.json(),saved);
    const concurrent=calls.length;
    await Promise.all([1,2,3].map(()=>fetch(bypassUrl,{headers:{'X-ApiCache-Bypass':'1'}}).then(r=>r.json())));
    assert.equal(calls.length,concurrent+3);
    const qBefore=calls.length;
    await fetch(qualityUrl,{headers:{'X-ApiCache-Bypass':'1'}});
    await fetch(qualityUrl+'&T=1');
    await fetch(qualityUrl+'&timestamp=1');
    await fetch(qualityUrl+'&t=1');
    await fetch(qualityUrl);
    assert.equal(calls.length,qBefore+4);
    const anon = root+'/qq/search/search_by_type?keyword=hello';
    assert.equal((await fetch(anon)).headers.get('x-cache'),'MISS');
    assert.equal((await fetch(root+'/api/v1/qq/search/search_by_type?keyword=hello')).headers.get('x-cache'),'HIT');
    for(let i=0;i<2;i++)assert.equal((await fetch(root+'/qq/search/search_by_type?keyword=error')).headers.get('x-cache'),'MISS');
    for(let i=0;i<2;i++)assert.equal((await fetch(root+'/qq/song/abc/url',{headers:{Cookie:raw}})).headers.get('x-cache'),'BYPASS');
    const post=await fetch(root+'/api/v1/qq/song/get_song_urls',{method:'POST',headers:{Cookie:raw,'Content-Type':'application/json'},body:'{"file_info":[{"mid":"abc"}]}'});
    assert.equal(post.status,200);assert.equal(calls.at(-1).body,'{"file_info":[{"mid":"abc"}]}');
    const failed=await fetch(root+'/api/v1/qq/fail',{headers:{Cookie:raw}});assert.equal(failed.status,422);assert.deepEqual(await failed.json(),{code:-1,msg:'bad',data:null});
    const cookies=await fetch(root+'/qq/cookie-test',{headers:{Cookie:raw}});assert.equal(cookies.headers.getSetCookie().length,2);assert.ok(cookies.headers.getSetCookie().every(x=>x.includes('Path=/qq/')));
    const proxyCookies=await fetch(root+'/proxy/qq/cookie-test',{headers:{Cookie:raw}});assert.equal(proxyCookies.headers.getSetCookie().length,0);
    const adminSave=await fetch(root+'/api/v1/admin/credentials/qq?adapter=qq',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cookie:raw})});
    assert.equal(adminSave.status,200);
    assert.equal((await fetch(root+'/api/v1/admin/credentials/qq/test?adapter=qq',{method:'POST'})).status,200);
    expiryResponse={code:0,msg:'ok',data:{expired:true}};
    const expired=await fetch(root+'/api/v1/qq/login/check_expired',{headers:{Cookie:raw}});
    assert.deepEqual(await expired.json(),expiryResponse);
    const expiredCheck=await fetch(root+'/api/v1/admin/credentials/qq/test?adapter=qq',{method:'POST'});
    assert.equal(expiredCheck.status,400);
    expiryResponse={code:0,msg:'ok',data:null};
    assert.equal((await fetch(root+'/api/v1/admin/credentials/qq/test?adapter=qq',{method:'POST'})).status,502);
    expiryResponse={code:0,msg:'ok',data:{expired:"false"}};
    assert.equal((await fetch(root+'/api/v1/admin/credentials/qq/test?adapter=qq',{method:'POST'})).status,502);
    expiryResponse={code:0,msg:'ok',data:{expired:false}};
    const libSave=await fetch(root+'/api/v1/admin/credentials/qq?adapter=lib',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cookie:'uin=42; qm_keyst=other-lib-key'})});
    assert.equal(libSave.status,200);
    assert.equal(creds.readRaw('qq','qq',true),raw);
    assert.equal(creds.readRaw('qq','lib',true),'uin=42; qm_keyst=other-lib-key');
    const status=await (await fetch(root+'/api/v1/admin/music/engine/qq')).json();assert.equal(status.data.available,true);
    assert.equal((await fetch(root+'/api/v1/admin/cache/purge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({service:'qq'})})).status,200);
    const docs=await fetch(root+'/upstream-docs/qq/docs/');assert.equal(docs.status,200);
    assert.match(await docs.text(),/swagger-ui-bundle\.js/);assert.match(docs.headers.get('content-security-policy'),/sandbox allow-scripts/);
    const schema=await (await fetch(root+'/upstream-docs/qq/openapi.json')).json();assert.equal(schema.servers[0].url,'/qq');assert.ok(schema.paths['/user/get_vip_info']);
    for(const asset of ['swagger-ui.css','swagger-ui-bundle.js']){const rr=await fetch(root+'/upstream-docs/qq/assets/'+asset);assert.equal(rr.status,200);await rr.arrayBuffer();}
    assert.equal((await fetch(root+'/upstream-docs/qq/assets/unknown.js')).status,404);
    assert.equal((await fetch(root+'/qq/swagger',{redirect:'manual'})).status,308);
    console.log('QQ gateway smoke passed: four native mounts, identity mapping, private/managed isolation, no fallback, cache bypass, errors, body and Set-Cookie');
  }finally{
    svc.logger.stop();svc.healthMonitor.stop();server.closeAllConnections();mock.closeAllConnections();await new Promise(r=>server.close(r));await new Promise(r=>mock.close(r));db.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
