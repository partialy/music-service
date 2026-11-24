const { searchSodaTrack } = require('../dist/modules/lib/soda-search');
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
    const target = new URL(url);
    if (target.pathname === '/x/web-interface/view') {
      return new Response(JSON.stringify({ code: 0, data: { cid: 1234 } }));
    }
    if (target.pathname === '/x/player/playurl') {
      return new Response(JSON.stringify({ code: 0, data: { dash: { audio: [{ id: 30280 }] } } }));
    }
    if (target.origin === 'https://www.jamendo.com' && target.pathname === '/api/tracks') {
      return new Response(JSON.stringify([{ id: 902165, stream: { mp3: 'https://example.com/audio' } }]));
    }
    if (target.hostname === 'itunes.apple.com') {
      if (target.pathname === '/search') return Response.json({ resultCount: 1, results: [{ trackId: 42 }] });
      if (target.searchParams.get('id') === '43') return Response.json({ resultCount: 1, results: [{ trackId: 43 }] });
      return Response.json({ resultCount: 1, results: [{ trackId: 42, previewUrl: 'https://example.com/preview' }] });
    }
    if (target.hostname === 'beta-luna.douyin.com') {
      return Response.json({ seo_track: { track: { id: '7304719759323564095' } }, lyric: { content: 'native' } });
    }
    if (target.hostname === 'api.qishui.com') {
      if (target.searchParams.get('q') === 'empty') return new Response('');
      if (target.searchParams.get('q') === 'mobile-only') {
        if (target.pathname.includes('/pc/')) return new Response('');
        return Response.json({ status_code: 0, result_groups: [{ data: [] }] });
      }
      return Response.json({ result_groups: [] });
    }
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
    assert.equal((await request('/lib/platform/list')).body.data.length, 11);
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
    const bili = await request('/lib/song/url?platform=bilibili&id=BV1smyDzEEqp');
    assert.equal(bili.body.success, true);
    assert.deepEqual(bili.body.data.data.dash.audio, [{ id: 30280 }]);
    assert.equal(new URL(requests.at(-1).url).searchParams.get('cid'), '1234');
    const beforeInvalid = requests.length;
    assert.equal((await request('/lib/song/url?platform=bilibili&id=invalid')).status, 400);
    assert.equal(requests.length, beforeInvalid);
    const jamendo = await request('/lib/song/url?platform=jamendo&id=902165');
    assert.equal(jamendo.body.success, true);
    assert.deepEqual(jamendo.body.data, [{ id: 902165, stream: { mp3: 'https://example.com/audio' } }]);
    assert.equal((await request('/lib/playlist/search?platform=jamendo&keyword=jazz&offset=20')).status, 400);
    const rank = await request('/lib/ranking/tracks?platform=wy&id=3778678');
    assert.equal(rank.body.success, true);
    assert.equal(new URL(requests.at(-1).url).pathname, '/api/v3/playlist/detail');
    const apple = await request('/lib/song/search?platform=apple&keyword=hello&country=cn');
    assert.deepEqual(apple.body.data, { resultCount: 1, results: [{ trackId: 42 }] });
    assert.equal(new URL(requests.at(-1).url).searchParams.get('country'), 'CN');
    const preview = await request('/lib/song/url?platform=apple&id=42');
    assert.equal(preview.body.data.results[0].previewUrl, 'https://example.com/preview');
    const missingPreview = await request('/lib/song/url?platform=apple&id=43');
    assert.equal(missingPreview.status, 200);
    assert.equal(missingPreview.body.success, false);
    assert.deepEqual(missingPreview.body.data, { resultCount: 1, results: [{ trackId: 43 }] });
    const soda = await request('/lib/song/lyric?platform=soda&id=7304719759323564095');
    assert.deepEqual(soda.body.data.lyric, { content: 'native' });
    const sodaSearch = await request('/lib/playlist/search?platform=soda&keyword=none');
    assert.equal(sodaSearch.body.success, true);
    const sodaEmpty = await request('/lib/song/search?platform=soda&keyword=empty');
    assert.equal(sodaEmpty.status, 502);
    assert.deepEqual(sodaEmpty.body, {
      code: -1, msg: 'Soda track search failed (web: empty response; android: empty response)', data: null, success: false,
    });
    const android = await request('/lib/song/search?platform=soda&keyword=mobile-only&offset=20&limit=10');
    assert.equal(android.body.success, true);
    assert.deepEqual(android.body.data, { status_code: 0, result_groups: [{ data: [] }] });
    assert.equal(new URL(requests.at(-2).url).pathname, '/luna/pc/search/track');
    const androidUrl = new URL(requests.at(-1).url);
    assert.equal(androidUrl.pathname, '/luna/search/track');
    assert.equal(androidUrl.searchParams.get('cursor'), '20');
    assert.equal(androidUrl.searchParams.get('count'), '10');
    const pcBody = { status_code: 0, result_groups: [] };
    const pc = await searchSodaTrack('fixture', 0, 20, { caller: 'cookie' }, 1000,
      () => assert.fail('PC success should stop the fallback'),
      async (url, cookies) => {
        assert.equal(url.origin, 'https://pc.example');
        assert.deepEqual(cookies, {});
        return { status: 200, data: pcBody, outcome: 'success' };
      },
      { SODA_PC_SEARCH_URL: 'https://pc.example/search' });
    assert.deepEqual(pc.data, pcBody);
    const chain = [];
    await searchSodaTrack('fixture', 0, 20, {}, 1000,
      async () => { chain.push('web'); return { status: 200, data: 'invalid', outcome: 'success' }; },
      async (url) => {
        chain.push(url.hostname);
        return url.hostname === 'pc.example'
          ? { status: 200, data: { status_code: 7 }, outcome: 'upstream' }
          : { status: 200, data: { result_groups: [] }, outcome: 'success' };
      },
      { SODA_PC_SEARCH_URL: 'https://pc.example/search' });
    assert.deepEqual(chain, ['pc.example', 'web', 'api.qishui.com']);
    console.log('Smoke passed: health, 240 module imports, raw payloads, proxy Cookie lifecycle and analytics');
  } finally {
    global.fetch = nativeFetch;
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}
smoke().catch((error) => { console.error(error); process.exitCode = 1; });
