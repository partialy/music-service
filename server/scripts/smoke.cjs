const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');

async function smoke() {
  const db = openDatabase(':memory:');
  const config = loadConfig({
    COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32),
    MUSIC_KG_URL: 'http://127.0.0.1:1',
    ADMIN_EMBED_ALLOW_ORIGINS: '["https://admin.example.com"]',
  });
  const services = buildServices(config, db);
  const server = createApp(config, services, db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const rootUrl = 'http://127.0.0.1:' + server.address().port;
  const base = rootUrl + '/api/v1';

  async function request(path, options) {
    const response = await fetch(base + path, options);
    return { status: response.status, headers: response.headers, body: await response.json() };
  }

  try {
    // 健康检查同时支持 /health 和 /api/v1/health
    assert.deepEqual((await request('/health')).body, { code: 0, msg: 'OK', data: { status: 'ok' }, success: true });
    assert.equal((await fetch(rootUrl + '/health')).status, 200);

    // 无登录管理接口与白名单 CORS
    const cfg = await request('/admin/system-config', { headers: { Origin: 'https://admin.example.com' } });
    assert.equal(cfg.status, 200);
    assert.equal(cfg.body.success, true);
    assert.equal(cfg.headers.get('access-control-allow-origin'), 'https://admin.example.com');

    const otherOrigin = await request('/admin/system-config', { headers: { Origin: 'https://evil.example' } });
    assert.equal(otherOrigin.status, 200);
    assert.equal(otherOrigin.headers.get('access-control-allow-origin'), null);

    // 已移除的 CMS 接口应返回 404
    assert.equal((await request('/admin/menus')).status, 404);
    assert.equal((await request('/admin/files')).status, 404);
    assert.equal((await request('/admin/dictionaries')).status, 404);

    // 离线引擎返回 503
    for (const path of [
      '/lib/platform/list',
      '/lib/song/search?platform=soda&keyword=music',
      '/proxy/lib/song/search?platform=wy&keyword=music',
    ]) {
      const pending = await request(path);
      assert.equal(pending.status, 503);
      assert.equal(pending.body.success, false);
      assert.equal(pending.body.data, null);
    }

    // 凭据生命周期（不回显密文）
    const save = await request('/admin/credentials/wy', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: '{"cookie":"managed=smoke-only"}',
    });
    assert.equal(save.status, 200);
    const credentials = (await request('/admin/credentials')).body.data;
    assert.equal(Object.hasOwn(credentials[0], 'sealed'), false);
    assert.equal((await request('/admin/credentials/wy/test', { method: 'POST' })).status, 503);
    assert.equal((await request('/kg/search')).status, 503);
    // 托管代理命中敏感路径黑名单返回 403
    assert.equal((await request('/proxy/kg/login')).status, 403);
    assert.equal((await request('/admin/credentials/wy', { method: 'DELETE' })).status, 200);
    assert.ok((await request('/admin/gateway/overview')).body.success);
    assert.ok((await request('/admin/music/overview')).body.success);

    services.logger.flush();
    assert.ok(db.prepare('SELECT COUNT(*) AS n FROM gateway_logs').get().n > 0);
    console.log('Smoke passed: health, slim admin, CORS, offline engines, credential lifecycle, gateway logs');
  } finally {
    services.logger.stop();
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}
smoke().catch((error) => { console.error(error); process.exitCode = 1; });
