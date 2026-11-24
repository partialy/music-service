const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createApp } = require('../dist/app');
const { loadConfig } = require('../dist/config/env');
const { buildServices } = require('../dist/index');
const { openDatabase } = require('../dist/db/database');
async function main() {
  const config = loadConfig(process.env);
  assert.ok(config.musicGoToken, 'Set MUSIC_GO_TOKEN and start Go engine');
  const db = openDatabase(':memory:');
  const server = createApp(config, buildServices(config, db), db).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port + '/api/v1';
  try {
    const res = await fetch(base + '/lib/platform/list');
    assert.equal(res.status, 200);
    const platforms = (await res.json()).data;
    assert.equal(platforms.length, 13);
    assert.ok(platforms.some(p => p.platform === 'soda'));
    assert.ok(platforms.some(p => p.platform === 'apple'));
    assert.ok(platforms.some(p => p.platform === 'spotify'));
    assert.equal((await fetch(base + '/lib/song/search?platform=wy')).status, 400);
    assert.equal((await fetch(base + '/lib/album/search?platform=fivesing&keyword=x')).status, 501);
    assert.equal((await fetch(base + '/lib/song/parse?platform=wy&link=http%3A%2F%2F127.0.0.1')).status, 400);
    assert.equal((await fetch(base + '/kg/search')).status, 400);
    const health = await (await fetch(base + '/admin/music/engine')).json();
    assert.equal(health.data.available, true);
    console.log('Live Go HTTP bridge passed: ' + platforms.length + ' registered platforms, errors and health');
  } finally { await new Promise(resolve => server.close(resolve)); db.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });