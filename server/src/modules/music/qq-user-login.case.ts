import assert from 'node:assert/strict';
import { test } from 'node:test';
import { QqUserLoginSessions, createQqUserLoginRouter } from './qq-user-login';
import express from 'express';
import { once } from 'node:events';
import { ApiError } from '../../api/types';

const owner = 'a'.repeat(64);
const other = 'b'.repeat(64);
const image = 'data:image/png;base64,YWJjZA==';
const fixture = () => {
  let clock = 1700000000000;
  let result: Record<string, unknown> = { status: 'waiting' };
  const calls: string[] = [];
  const engine = { invoke: async (platform: string, action: string, args: Record<string, unknown>) => {
    assert.equal(platform, 'qq');
    calls.push(action);
    if (action === 'login.create') {
      assert.ok(['qq', 'wx'].includes(String(args.loginType)));
      return JSON.stringify({ key: 'private-upstream-key', expires_at: clock / 1000 + 120, image_url: image });
    }
    assert.equal(args.key, 'private-upstream-key');
    return JSON.stringify(result);
  } };
  return { engine, sessions: new QqUserLoginSessions(engine, () => clock), calls,
    advance: (ms: number) => { clock += ms; },
    result: (next: Record<string, unknown>) => { result = next; } };
};

test('one owner, opaque session, throttle, one-time delivery', async () => {
  const f = fixture();
  const s = await f.sessions.create(owner, 'qq');
  assert.equal(s.imageUrl, image);
  assert.equal(s.expiresAt, 1700000120000);
  assert.ok(!JSON.stringify(s).includes('private-upstream-key'));
  await assert.rejects(f.sessions.create(owner, 'qq'), /Cancel/);
  await assert.rejects(f.sessions.check(other, s.sessionId), /unavailable/);
  f.sessions.cancel(other, s.sessionId);
  assert.deepEqual(await f.sessions.check(owner, s.sessionId), { status: 'waiting' });
  await assert.rejects(f.sessions.check(owner, s.sessionId), /frequent/);
  f.advance(2000);
  f.result({ status: 'success', cookie: 'uin=123; skey=synthetic' });
  assert.deepEqual(await f.sessions.check(owner, s.sessionId), { status: 'success', cookie: 'uin=123; skey=synthetic' });
  await assert.rejects(f.sessions.check(owner, s.sessionId), /unavailable/);
  assert.equal(f.calls.length, 3);
});

test('expiry, cancellation and invalid credentials fail closed', async () => {
  const f = fixture();
  const s = await f.sessions.create(owner, 'wx');
  f.advance(120000);
  await assert.rejects(f.sessions.check(owner, s.sessionId), /expired/);
  const s2 = await f.sessions.create(owner, 'qq');
  f.sessions.cancel(owner, s2.sessionId);
  await assert.rejects(f.sessions.check(owner, s2.sessionId), /unavailable/);
  const s3 = await f.sessions.create(owner, 'qq');
  f.result({ status: 'success', cookies: { uin: '123; injected=1' } });
  await assert.rejects(f.sessions.check(owner, s3.sessionId), /Invalid login cookie/);
  await assert.rejects(f.sessions.check(owner, s3.sessionId), /unavailable/);
});

test('concurrent checks and cancelled in-flight result cannot deliver credentials', async () => {
  let complete!: (value: string) => void;
  const sessions = new QqUserLoginSessions({ invoke: async (_p, action) => {
    if (action === 'login.create') return JSON.stringify({key:'x',image_url:image,expires_at: Math.floor(Date.now()/1000)+120});
    return new Promise<string>(resolve => { complete = resolve; });
  } });
  const s = await sessions.create(owner, 'qq');
  const pending = sessions.check(owner, s.sessionId);
  await assert.rejects(sessions.check(owner, s.sessionId), /frequent/);
  sessions.cancel(owner, s.sessionId);
  complete(JSON.stringify({status:'success',cookie:'uin=123'}));
  await assert.rejects(pending, /unavailable/);
});

test('internal route authenticates before invoking engine and never caches', async () => {
  const f = fixture();
  f.advance(Date.now() - 1700000000000);
  const app = express();
  app.use(express.json(), createQqUserLoginRouter(f.engine, 'synthetic-test-token'));
  app.use((err: ApiError, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(err.status).json({ error: err.message });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const addr = server.address();
    assert.ok(addr && typeof addr !== 'string');
    const url = 'http://127.0.0.1:' + addr.port + '/create';
    const body = JSON.stringify({owner, loginType:'qq'});
    const denied = await fetch(url, {method:'POST',headers:{'Content-Type':'application/json'},body});
    assert.equal(denied.status, 403);
    assert.equal(f.calls.length, 0);
    const allowed = await fetch(url, {method:'POST',headers:{'Content-Type':'application/json','X-Music-Admin-Token':'synthetic-test-token'},body});
    assert.equal(allowed.status, 200);
    assert.equal(allowed.headers.get('cache-control'), 'private, no-store');
    assert.equal(f.calls.length, 1);
    assert.ok(!(await allowed.text()).includes('private-upstream-key'));
  } finally {
    await new Promise<void>((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});
