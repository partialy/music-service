import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import express from 'express';
import { createAdminAuth } from './auth';

async function fixture(fn: (base: string, advance: (ms: number) => void) => Promise<void>) {
  let now = 1700000000000;
  const auth = createAdminAuth({ username: 'admin', password: 'synthetic-test-passphrase', serviceToken: 'synthetic-service-token', now: () => now });
  const app = express();
  app.set('trust proxy', 'loopback');
  app.use(express.json());
  app.use('/api/v1/admin/auth', auth.router);
  app.use('/api/v1/admin', auth.requireAdmin);
  app.get('/api/v1/admin/settings', (_req, res) => res.json({ ok: true }));
  app.post('/api/v1/admin/music/user-login/qq/create', (_req, res) => res.json({ ok: true }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  try { await fn('http://127.0.0.1:' + addr.port + '/api/v1/admin', ms => { now += ms; }); }
  finally { await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve())); }
}
function login(base: string, password = 'synthetic-test-passphrase') {
  return fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password }) });
}

test('管理接口默认拒绝，登录会话生效并可退出', async () => fixture(async base => {
  assert.equal((await fetch(base+'/settings')).status,401);
  assert.equal((await fetch(base+'/settings',{headers:{'X-Music-Admin-Token':'synthetic-service-token'}})).status,401);
  const result = await login(base);
  assert.equal(result.status,200);
  const setCookie = result.headers.get('set-cookie')!;
  assert.match(setCookie,/HttpOnly/i);
  assert.match(setCookie,/SameSite=Strict/i);
  assert.match(setCookie,/Path=\/api\/v1\/admin/i);
  assert.equal(result.headers.get('cache-control'),'private, no-store');
  const cookie = setCookie.split(';')[0]!;
  assert.ok(!JSON.stringify(await result.json()).includes(cookie.split('=')[1]!));
  assert.equal((await fetch(base+'/settings',{headers:{cookie}})).status,200);
  assert.equal((await fetch(base+'/auth/me',{headers:{cookie}})).status,200);
  assert.equal((await fetch(base+'/auth/logout',{method:'POST',headers:{cookie}})).status,200);
  assert.equal((await fetch(base+'/settings',{headers:{cookie}})).status,401);
}));
test('失败限流及固定会话过期', async () => fixture(async (base, advance) => {
  for(let i=0;i<5;i++) assert.equal((await login(base,'incorrect')).status,401);
  assert.equal((await login(base)).status,429);
  advance(15*60_000);
  const result=await login(base);
  assert.equal(result.status,200);
  const cookie=result.headers.get('set-cookie')!.split(';')[0]!;
  advance(8*60*60_000);
  assert.equal((await fetch(base+'/auth/me',{headers:{cookie}})).status,401);
}));
test('独立服务令牌仅能调用QQ用户登录中继', async () => fixture(async base => {
  const result=await login(base);
  const cookie=result.headers.get('set-cookie')!.split(';')[0]!;
  const endpoint=base+'/music/user-login/qq/create';
  assert.equal((await fetch(endpoint,{method:'POST',headers:{cookie}})).status,403);
  assert.equal((await fetch(endpoint,{method:'POST',headers:{'X-Music-Admin-Token':'synthetic-service-token'}})).status,200);
  assert.equal((await fetch(base+'/settings',{headers:{'X-Music-Admin-Token':'synthetic-service-token'}})).status,401);
}));

test('HTTP 与 HTTPS 代理下均可登录，Cookie Secure 跟随请求协议', async () => fixture(async base => {
  const result = await login(base);
  assert.equal(result.status, 200);
  const cookie = result.headers.get('set-cookie')!;
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Strict/i);
  assert.doesNotMatch(cookie, /;\s*Secure(?:;|$)/i);
  assert.equal((await fetch(base + '/auth/me', { headers: { cookie: cookie.split(';')[0]! } })).status, 200);
  const https = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-Proto': 'https' }, body: JSON.stringify({ username: 'admin', password: 'synthetic-test-passphrase' }) });
  assert.equal(https.status, 200);
  assert.match(https.headers.get('set-cookie')!, /;\s*Secure(?:;|$)/i);
}));
