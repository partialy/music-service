const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
const { kgRoutes } = require('../dist/modules/kg/route-manifest');

async function smoke() {
  const db = openDatabase(':memory:');
  const config = loadConfig({ COOKIE_ENCRYPTION_KEY: 'ab'.repeat(32) });
  const server = createApp(config, buildServices(config, db), db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const nativeFetch = global.fetch;
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  const requests = [];
  global.fetch = async (url, options) => {
    requests.push({ url: String(url), cookie: options.headers.Cookie });
    const failed = String(url).includes('failure');
    return new Response(JSON.stringify(failed ? { code: 500, data: { native: 1 } } : { code: 200, result: ['native'] }));
  };

  async function request(path, options) {
    const response = await nativeFetch(base + path, options);
    return { status: response.status, body: await response.json() };
  }
  try {
    const localhost = { Origin: 'http://localhost:5200', 'Content-Type': 'application/json' };
    const menus = await request('/admin/menus');
    assert.ok(menus.body.success);
    const savedMenus = await request('/admin/menus', {
      method: 'PUT', headers: localhost, body: JSON.stringify({ items: menus.body.data }),
    });
    assert.equal(savedMenus.status, 200);
    assert.equal(savedMenus.body.success, true);
    const rejectedOrigin = await request('/admin/menus', {
      method: 'PUT', headers: { ...localhost, Origin: 'https://unrelated.example' }, body: '{}',
    });
    assert.equal(rejectedOrigin.status, 403);
    assert.equal(Object.keys(kgRoutes).length, 240);
    for (const name of Object.values(kgRoutes)) {
      assert.equal(typeof require('../dist/modules/kg/legacy/module/' + name), 'function', name);
    }
    assert.deepEqual((await request('/health')).body, { code: 0, msg: 'OK', data: { status: 'ok' }, success: true });
    assert.equal((await request('/lib/platform/list')).body.data.length, 9);
    const first = await request('/lib/song/search?platform=wy&keyword=music', { headers: { Cookie: 'client=direct' } });
    assert.deepEqual(first.body.data, { code: 200, result: ['native'] });
    assert.equal(requests.at(-1).cookie, 'client=direct');
    const failed = await request('/lib/song/search?platform=wy&keyword=failure');
    assert.deepEqual(failed, {
      status: 200, body: { code: -1, msg: 'Upstream request failed', data: { code: 500, data: { native: 1 } }, success: false },
    });
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=test')).status, 503);
    const save = await request('/admin/credentials/wy', {
      method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: '{"cookie":"managed=smoke-only"}',
    });
    assert.equal(save.status, 200);
    const managed = await request('/proxy/lib/song/search?platform=wy&keyword=test', { headers: { Cookie: 'client=ignored' } });
    assert.equal(managed.body.code, 0);
    assert.equal(requests.at(-1).cookie, 'managed=smoke-only');
    assert.equal((await request('/proxy/kg/login')).status, 404);
    const totals = (await request('/admin/music/overview')).body.data;
    assert.equal(totals.succeeded, 3);
    assert.equal(totals.failed, 2);
    assert.equal(totals.errorRate, 0.4);
    assert.equal((await request('/admin/music/requests')).body.data.total, 6);
    const credentials = (await request('/admin/credentials')).body.data;
    assert.equal(Object.hasOwn(credentials[0], 'sealed'), false);
    await request('/admin/credentials/wy', { method: 'DELETE' });
    assert.equal((await request('/proxy/lib/song/search?platform=wy&keyword=test')).status, 503);
    console.log('Smoke passed: health, 240 module imports, raw payloads, proxy Cookie lifecycle and analytics');
  } finally {
    global.fetch = nativeFetch;
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}
smoke().catch((error) => { console.error(error); process.exitCode = 1; });
