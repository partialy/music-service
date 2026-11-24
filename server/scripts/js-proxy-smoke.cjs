const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { gzipSync } = require('node:zlib');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');

async function main() {
  const seen = [];
  const mocks = [];
  for (const engine of ['kg','wy','kg-lite']) {
    const mock = http.createServer(async (req,res) => {
      const chunks=[];
      for await (const c of req) chunks.push(c);
      const body=Buffer.concat(chunks);
      seen.push({engine,url:req.url,method:req.method,headers:req.headers,body});
      res.setHeader('Set-Cookie',['a=first; Path=/; Domain=upstream.invalid; HttpOnly','b=second; Path=/; Expires=Wed, 21 Oct 2030 07:28:00 GMT']);
      res.setHeader('X-Native-Header','native');
      const p=req.url.split('?')[0];
      if(p==='/binary') {res.setHeader('Content-Type','application/octet-stream');return res.end(body);}
      if(p==='/redirect') {res.writeHead(302,{Location:'/native/test?next=1'});return res.end();}
      if(p==='/not-found') {res.writeHead(404,{'Content-Type':'application/json'});return res.end('{"code":404}');}
      if(p==='/compressed') {res.setHeader('Content-Type','application/json');res.setHeader('Content-Encoding','gzip');return res.end(gzipSync('{"native":9007199254740993}'));}
      res.setHeader('Content-Type','application/json');
      if(req.url.includes('keywords=leak')) return res.end('{"cookie":"managed-secret"}');
      res.statusCode=p==='/native/test'?201:200;
      res.end('{"native":9007199254740993}');
    }).listen(0,'127.0.0.1');
    await once(mock,'listening');mocks.push(mock);
  }
  const url=i=>'http://127.0.0.1:'+mocks[i].address().port;
  const c=loadConfig({MUSIC_KG_URL:url(0),MUSIC_WY_URL:url(1),MUSIC_KG_LITE_URL:url(2),COOKIE_ENCRYPTION_KEY:'ab'.repeat(32)});
  const db=openDatabase(':memory:');
  const server=createApp(c,buildServices(c,db),db).listen(0,'127.0.0.1');await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api/v1';
  const request=(route,options)=>fetch(base+route,options);
  try {
    for(const engine of ['kg','wy','kg-lite']) {
      const direct='/'+engine, proxy='/proxy/'+engine, platform=engine==='wy'?'wy':'kg';
      const body='{"keywords":"test","nativeExtra":9007199254740993}';
      const r=await request(direct+'/native/test?x=1&x=2&raw=a%20b',{
        method:'POST',headers:{'Content-Type':'application/json','Cookie':'caller=own-value','Authorization':'caller-auth','X-Custom':'native'},body});
      assert.equal(r.status,201);
      assert.match(await r.text(),/"data":\{"native":9007199254740993\}/);
      const last=seen.at(-1);assert.equal(last.engine,engine);assert.equal(last.method,'POST');
      assert.equal(last.url,'/native/test?x=1&x=2&raw=a%20b');assert.equal(last.body.toString(),body);
      assert.equal(last.headers.cookie,'caller=own-value');assert.equal(last.headers.authorization,'caller-auth');assert.equal(last.headers['x-custom'],'native');
      assert.equal(r.headers.get('x-native-header'),'native');
      const cookies=r.headers.getSetCookie();assert.equal(cookies.length,2);
      assert.ok(cookies.every(v=>v.includes('Path=/api/v1/'+engine+'/')&&!/Domain=/i.test(v)));
      assert.match(cookies[1],/Expires=Wed, 21 Oct 2030/);
      const buf=Buffer.from([0,1,2,255]);
      const binary=await request(direct+'/binary',{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:buf});
      assert.deepEqual(Buffer.from(await binary.arrayBuffer()),buf);
      const redirect=await request(direct+'/redirect',{redirect:'manual'});
      assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'/api/v1/'+engine+'/native/test?next=1');
      const missing=await request(direct+'/not-found');assert.equal(missing.status,404);
      assert.deepEqual((await missing.json()).data,{code:404});
      const compressed=await request(direct+'/compressed');assert.equal(compressed.headers.get('content-encoding'),null);
      assert.match(await compressed.text(),/9007199254740993/);
      const saved=await request('/admin/credentials/'+platform+'?adapter='+engine,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({cookie:'token=managed-secret'})});
      assert.equal(saved.status,200);
      const shared=await request(proxy+'/search?keywords=test');assert.equal(shared.status,200);
      assert.equal(seen.at(-1).headers.cookie,'token=managed-secret');assert.equal(shared.headers.getSetCookie().length,0);
      const sharedPost=await request(proxy+'/search',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"keywords":"test"}'});
      assert.equal(sharedPost.status,200);assert.equal(seen.at(-1).headers.cookie,'token=managed-secret');
      const caller=await request(proxy+'/native/test',{method:'POST',headers:{Cookie:'caller=own-value'},body:'x'});
      assert.equal(caller.status,201);assert.equal(seen.at(-1).headers.cookie,'caller=own-value');
      assert.equal(caller.headers.getSetCookie().length,2);assert.ok(caller.headers.getSetCookie()[0].includes('Path=/api/v1/proxy/'+engine+'/'));
      const ownQuery=await request(proxy+'/search?keywords=test&cookie=caller%3Down');
      assert.equal(ownQuery.status,200);assert.equal(seen.at(-1).headers.cookie,undefined);assert.match(seen.at(-1).url,/cookie=caller%3Down/);
      const ownBody=await request(proxy+'/search',{method:'POST',headers:{'Content-Type':'application/json'},body:'{"keywords":"test","cookie":"caller=own"}'});
      assert.equal(ownBody.status,200);assert.equal(seen.at(-1).headers.cookie,undefined);
      assert.equal((await request(proxy+'/native/test')).status,201);assert.equal(seen.at(-1).headers.cookie,undefined);
      assert.equal((await request(proxy+'/search?keywords=leak')).status,502);
      assert.equal((await request(proxy+'/search?keywords=test&extra=1')).status,400);
      assert.ok(db.prepare('SELECT COUNT(*) AS n FROM request_logs WHERE module=?').get(engine).n>0);
    }
    const before=seen.length;
    assert.equal((await request('/wy/api?uri=/api/example')).status,403);
    assert.equal((await request('/wy/%61pi')).status,403);
    assert.equal(seen.length,before);
    console.log('JS generic proxy smoke passed: all engines, native methods/body/query, cookies, headers, status, binary, gzip, redirects, managed isolation');
  } finally {
    await new Promise(r=>server.close(r));db.close();
    await Promise.all(mocks.map(m=>new Promise(r=>m.close(r))));
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
