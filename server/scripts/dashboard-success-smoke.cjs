const assert = require('node:assert/strict');
const { openDatabase } = require('../dist/db/database');
const { RequestLogRepository } = require('../dist/repositories/request-log.repository');
const db = openDatabase(':memory:');
try {
  const repo = new RequestLogRepository(db);
  const now = new Date('2026-11-24T15:30:00.000Z');
  const first = Date.parse('2026-11-23T16:00:00.000Z');
  const hour = 3600000;
  const empty = repo.dashboard(new Date(first).toISOString(), now).successTrend24;
  assert.equal(empty.length, 24);
  assert.equal(empty[0].hour, first);
  assert.equal(empty[23].hour, first + 23 * hour);
  assert.ok(empty.every(p => p.total === 0 && p.succeeded === 0 && p.successRate === null));
  // Normal request logs are optional. Music logs must be counted even without them.
  const music = db.prepare('INSERT INTO request_logs VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  let id = 0;
  function addMusic(time, status, module = 'kg-lite') {
    music.run('music-'+ ++id, time, '/search', 'GET', module, 'kg', 'direct', status, status < 400 ? 'success' : 'server', 1);
  }
  addMusic(first + 10, 200);
  assert.equal(repo.successTrend24(now)[0].successRate, 100);
  db.exec('CREATE TABLE IF NOT EXISTS request_log (time TEXT NOT NULL, path TEXT NOT NULL, status INTEGER NOT NULL)');
  const normal = db.prepare('INSERT INTO request_log(time, path, status) VALUES (?, ?, ?)');
  function addNormal(time, status, path = '/api/v1/site-settings') {
    normal.run(new Date(time).toISOString(), path, status);
  }
  addNormal(first + 100, 503);
  addNormal(first + 200, 302);
  addNormal(first + 300, 500, '/api/v1/admin/home');
  addMusic(first - 1, 200);
  addNormal(first - 1, 200);
  addMusic(first + hour, 503, 'kg');
  addMusic(first + hour + 1, 499, 'wy');
  addMusic(first + 23 * hour + 1, 200, 'lib');
  addMusic(now.getTime() + 1, 500);
  addNormal(now.getTime() + 1, 500);
  const trend = repo.successTrend24(now);
  assert.deepEqual(trend[0], {hour:first,total:3,succeeded:2,successRate:66.7});
  assert.deepEqual(trend[1], {hour:first+hour,total:2,succeeded:0,successRate:0});
  assert.deepEqual(trend[2], {hour:first+2*hour,total:0,succeeded:0,successRate:null});
  assert.deepEqual(trend[23], {hour:first+23*hour,total:1,succeeded:1,successRate:100});
  assert.equal(trend.reduce((n,p)=>n+p.total,0),6);
  console.log('Dashboard success trend smoke passed: 24 hours, mixed logs, 0/100/null, time boundaries');
} finally { db.close(); }