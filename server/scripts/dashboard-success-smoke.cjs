const assert = require('node:assert/strict');
const { openDatabase } = require('../dist/db/database');
const { ConfigRepository } = require('../dist/repositories/config.repository');
const { ConfigManager } = require('../dist/config/config-manager');
const { SystemConfigService } = require('../dist/services/system-config.service');
const { GatewayLogger } = require('../dist/observability/logger');
const { GatewayMetricsService } = require('../dist/observability/metrics');

const db = openDatabase(':memory:');
try {
  const sysConfig = new SystemConfigService(new ConfigManager(new ConfigRepository(db)));
  sysConfig.update({ ...sysConfig.get(), consoleLogEnabled: false });
  const logger = new GatewayLogger(db, sysConfig, 100, 60_000);
  const metrics = new GatewayMetricsService(db, logger);

  const hour = 3_600_000;
  const base = Math.floor(Date.now() / hour) * hour - 2 * hour;

  logger.record({
    reqId: 'r1', createdAt: base + 100, service: 'wy', platform: 'wy', mode: 'direct',
    method: 'GET', path: '/search', querySummary: 'keywords=a', status: 200,
    outcome: 'success', cacheStatus: 'MISS', durationMs: 120, upstreamMs: 110, clientIp: '127.0.0.1',
  });
  logger.record({
    reqId: 'r2', createdAt: base + 200, service: 'wy', platform: 'wy', mode: 'direct',
    method: 'GET', path: '/search', querySummary: 'keywords=a', status: 200,
    outcome: 'success', cacheStatus: 'HIT', durationMs: 5, upstreamMs: 0, clientIp: '127.0.0.1',
  });
  logger.record({
    reqId: 'r3', createdAt: base + hour + 100, service: 'kg', platform: 'kg', mode: 'proxy',
    method: 'GET', path: '/top/song', querySummary: null, status: 502,
    outcome: 'upstream', cacheStatus: 'MISS', durationMs: 1500, upstreamMs: 1490, clientIp: '127.0.0.1',
  });

  // overview() 会自动 flush 内存队列
  const ov = metrics.overview({ from: base, to: base + 3 * hour, limit: 20, offset: 0 });
  assert.equal(ov.total, 3);
  assert.equal(ov.succeeded, 2);
  assert.equal(ov.failed, 1);
  assert.equal(ov.cacheHits, 1);
  assert.equal(ov.cacheMisses, 2);
  assert.equal(ov.cacheHitRate, 33.3);
  assert.equal(ov.successRate, 66.7);
  assert.equal(ov.trend.length, 2);
  assert.equal(ov.topPaths[0].path, '/search');
  assert.equal(ov.latencyBuckets.lt100, 1);
  assert.equal(ov.latencyBuckets.lt300, 1);
  assert.equal(ov.latencyBuckets.lt3000, 1);

  const logs = metrics.listLogs({ from: base, to: base + 3 * hour, cacheStatus: 'HIT', limit: 20, offset: 0 });
  assert.equal(logs.total, 1);
  assert.equal(logs.list[0].req_id, 'r2');

  const cleaned = metrics.cleanupLogs({ mode: 'keepLatest', count: 1 });
  assert.equal(cleaned.deleted, 2);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM gateway_logs').get().n, 1);

  logger.stop();
  console.log('Gateway metrics & async batch logger smoke passed: hourly rollup, cache hit rate, buckets, cleanup');
} finally {
  db.close();
}
