import assert from 'node:assert/strict';
import { test } from 'node:test';
import { once } from 'node:events';
import { createApp } from '../../app';
import { loadConfig } from '../../config/env';
import { buildServices } from '../../index';
import { openDatabase } from '../../db/database';

test('应用级管理路由鉴权、公开 API 与内部令牌隔离', async () => {
  const db = openDatabase(':memory:');
  const config = loadConfig({ NODE_ENV: 'test', ADMIN_USERNAME: 'test-admin', ADMIN_PASSWORD: 'synthetic-admin-passphrase',
    MUSIC_ADMIN_TOKEN: 'synthetic-service-token', COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32), MUSIC_GO_URL: 'http://127.0.0.1:1' });
  const app = createApp(config, buildServices(config, db), db);
  const server = app.listen(0, '127.0.0.1');
  await once(server,'listening');
  const addr = server.address();
  assert.ok(addr && typeof addr !== 'string');
  const base = 'http://127.0.0.1:' + addr.port + '/api/v1';
  try {
    for (const endpoint of ['/admin/menus','/admin/credentials','/admin/configs','/admin/dictionaries']) {
      assert.equal((await fetch(base + endpoint)).status,401,endpoint);
    }
    assert.equal((await fetch(base + '/admin/backups/database',{method:'POST'})).status,401);
    assert.equal((await fetch(base + '/admin/credentials',{headers:{'X-Music-Admin-Token':'synthetic-service-token'}})).status,401);
    const health = await fetch(base+'/health');
    assert.equal(health.status,200);
    assert.equal((await fetch(base+'/site-settings')).status,200);
    // 管理接口不校验来源，未登录请求仍由鉴权返回 401。
    assert.equal((await fetch(base + '/admin/menus', { headers: { Origin: 'https://untrusted.example' } })).status, 401);
    const login = await fetch(base+'/admin/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username:'test-admin',password:'synthetic-admin-passphrase'})});
    assert.equal(login.status,200);
    const cookie = login.headers.get('set-cookie')?.split(';')[0];
    assert.ok(cookie);
    assert.equal((await fetch(base+'/admin/menus',{headers:{cookie}})).status,200);
    assert.equal((await fetch(base+'/admin/credentials',{headers:{cookie}})).status,200);
    assert.equal((await fetch(base+'/admin/music/user-login/qq/create',{method:'POST',headers:{cookie}})).status,403);
    const service = await fetch(base+'/admin/music/user-login/qq/create',{method:'POST',headers:{'Content-Type':'application/json','X-Music-Admin-Token':'synthetic-service-token'},body:'{}'});
    assert.equal(service.status,400); // authenticated, invalid request rejected by the real relay
    assert.equal((await fetch(base+'/admin/auth/logout',{method:'POST',headers:{cookie}})).status,200);
    assert.equal((await fetch(base+'/admin/menus',{headers:{cookie}})).status,401);
  } finally {
    await new Promise<void>((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
    db.close();
  }
});
