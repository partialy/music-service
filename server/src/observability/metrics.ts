import type Database from 'better-sqlite3';
import { z } from 'zod';
import type { GatewayLogger } from './logger';

const HOUR_MS = 3_600_000;

export const metricsFilterSchema = z.object({
  from: z.coerce.number().int().nonnegative().optional(),
  to: z.coerce.number().int().nonnegative().optional(),
  service: z.enum(['kg', 'kg-lite', 'lib', 'wy', 'qq']).optional(),
  module: z.enum(['kg', 'kg-lite', 'lib', 'wy', 'qq']).optional(),
  platform: z.string().max(32).optional(),
  mode: z.enum(['direct', 'proxy']).optional(),
  cacheStatus: z.enum(['HIT', 'MISS', 'BYPASS']).optional(),
  outcome: z.enum(['success', 'input', 'cancelled', 'upstream', 'timeout', 'credentials', 'server']).optional(),
  path: z.string().max(300).optional(),
  reqId: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().nonnegative().default(0),
});

export const logCleanupSchema = z.discriminatedUnion('mode', [
  z.strictObject({ mode: z.literal('beforeTime'), time: z.coerce.number().int().nonnegative() }),
  z.strictObject({ mode: z.literal('keepLatest'), count: z.number().int().min(0).max(1_000_000) }),
  z.strictObject({ mode: z.literal('all') }),
]);

export type MetricsFilter = z.infer<typeof metricsFilterSchema>;

export class GatewayMetricsService {
  constructor(
    private readonly db: Database.Database,
    private readonly logger: GatewayLogger,
  ) {}

  overview(filter: MetricsFilter) {
    // 保证最新内存队列日志立即可见
    this.logger.flush();
    const now = Date.now();
    const from = filter.from ?? now - 24 * HOUR_MS;
    const to = filter.to ?? now;
    const service = filter.service ?? filter.module;
    const startHour = Math.floor(from / HOUR_MS) * HOUR_MS;
    const endHour = Math.floor(to / HOUR_MS) * HOUR_MS;

    const clauses = ['hour BETWEEN ? AND ?'];
    const bindings: Array<string | number> = [startHour, endHour];
    if (service) { clauses.push('service = ?'); bindings.push(service); }
    if (filter.platform) { clauses.push('platform = ?'); bindings.push(filter.platform); }
    if (filter.mode) { clauses.push('mode = ?'); bindings.push(filter.mode); }
    const where = clauses.join(' AND ');

    const agg = this.db.prepare(`
      SELECT
        COALESCE(SUM(total), 0) AS total,
        COALESCE(SUM(succeeded), 0) AS succeeded,
        COALESCE(SUM(failed), 0) AS failed,
        COALESCE(SUM(input_errors), 0) AS inputErrors,
        COALESCE(SUM(cancelled), 0) AS cancelled,
        COALESCE(SUM(cache_hits), 0) AS cacheHits,
        COALESCE(SUM(cache_misses), 0) AS cacheMisses,
        COALESCE(SUM(duration_sum_ms), 0) AS durationSumMs,
        COALESCE(SUM(b_100), 0) AS b100,
        COALESCE(SUM(b_300), 0) AS b300,
        COALESCE(SUM(b_1000), 0) AS b1000,
        COALESCE(SUM(b_3000), 0) AS b3000,
        COALESCE(SUM(b_over), 0) AS bOver
      FROM gateway_metrics_hourly WHERE ${where}
    `).get(...bindings) as {
      total: number; succeeded: number; failed: number; inputErrors: number; cancelled: number;
      cacheHits: number; cacheMisses: number; durationSumMs: number;
      b100: number; b300: number; b1000: number; b3000: number; bOver: number;
    };

    const trend = this.db.prepare(`
      SELECT hour,
        SUM(total) AS total,
        SUM(succeeded) AS succeeded,
        SUM(failed) AS failed,
        SUM(cache_hits) AS cacheHits,
        SUM(cache_misses) AS cacheMisses
      FROM gateway_metrics_hourly
      WHERE ${where}
      GROUP BY hour ORDER BY hour ASC
    `).all(...bindings) as Array<{
      hour: number; total: number; succeeded: number; failed: number; cacheHits: number; cacheMisses: number;
    }>;

    const byService = this.db.prepare(`
      SELECT service, SUM(total) AS total, SUM(failed) AS failed,
        SUM(cache_hits) AS cacheHits, SUM(cache_misses) AS cacheMisses
      FROM gateway_metrics_hourly
      WHERE ${where}
      GROUP BY service ORDER BY total DESC
    `).all(...bindings) as Array<{
      service: string; total: number; failed: number; cacheHits: number; cacheMisses: number;
    }>;

    const topPaths = this.db.prepare(`
      SELECT service, path, COUNT(*) AS count,
        SUM(CASE WHEN cache_status = 'HIT' THEN 1 ELSE 0 END) AS cacheHits,
        ROUND(AVG(duration_ms), 1) AS avgMs
      FROM gateway_logs
      WHERE created_at BETWEEN ? AND ?
        ${service ? 'AND service = ?' : ''}
        ${filter.platform ? 'AND platform = ?' : ''}
        ${filter.mode ? 'AND mode = ?' : ''}
      GROUP BY service, path ORDER BY count DESC LIMIT 10
    `).all(
      from,
      to,
      ...[service, filter.platform, filter.mode].filter((v): v is string => Boolean(v)),
    );

    const classified = agg.succeeded + agg.failed;
    const cacheableTotal = agg.cacheHits + agg.cacheMisses;
    const avgMs = agg.total > 0 ? Math.round(agg.durationSumMs / agg.total) : null;
    const p95ApproxMs = approximateP95(agg);

    return {
      total: agg.total,
      succeeded: agg.succeeded,
      failed: agg.failed,
      inputErrors: agg.inputErrors,
      cancelled: agg.cancelled,
      cacheHits: agg.cacheHits,
      cacheMisses: agg.cacheMisses,
      cacheHitRate: cacheableTotal > 0 ? Math.round((agg.cacheHits / cacheableTotal) * 1000) / 10 : 0,
      avgMs,
      p95Ms: p95ApproxMs,
      errorRate: classified > 0 ? agg.failed / classified : 0,
      successRate: classified > 0 ? Math.round((agg.succeeded / classified) * 1000) / 10 : null,
      latencyBuckets: {
        lt100: agg.b100,
        lt300: agg.b300,
        lt1000: agg.b1000,
        lt3000: agg.b3000,
        gte3000: agg.bOver,
      },
      trend,
      byService,
      topPaths,
    };
  }

  errors(filter: MetricsFilter) {
    this.logger.flush();
    const now = Date.now();
    const from = filter.from ?? now - 24 * HOUR_MS;
    const to = filter.to ?? now;
    const service = filter.service ?? filter.module;
    const clauses = ['created_at BETWEEN ? AND ?', "outcome IN ('upstream','timeout','credentials','server')"];
    const bindings: Array<string | number> = [from, to];
    if (service) { clauses.push('service = ?'); bindings.push(service); }
    if (filter.platform) { clauses.push('platform = ?'); bindings.push(filter.platform); }
    if (filter.mode) { clauses.push('mode = ?'); bindings.push(filter.mode); }

    return this.db.prepare(`
      SELECT service AS module, service, platform, path AS route, outcome, COUNT(*) AS total
      FROM gateway_logs
      WHERE ${clauses.join(' AND ')}
      GROUP BY service, platform, path, outcome
      ORDER BY total DESC LIMIT ? OFFSET ?
    `).all(...bindings, filter.limit, filter.offset);
  }

  listLogs(filter: MetricsFilter) {
    this.logger.flush();
    const now = Date.now();
    const from = filter.from ?? now - 24 * HOUR_MS;
    const to = filter.to ?? now;
    const service = filter.service ?? filter.module;
    const clauses = ['created_at BETWEEN ? AND ?'];
    const bindings: Array<string | number> = [from, to];
    if (service) { clauses.push('service = ?'); bindings.push(service); }
    if (filter.platform) { clauses.push('platform = ?'); bindings.push(filter.platform); }
    if (filter.mode) { clauses.push('mode = ?'); bindings.push(filter.mode); }
    if (filter.cacheStatus) { clauses.push('cache_status = ?'); bindings.push(filter.cacheStatus); }
    if (filter.outcome) { clauses.push('outcome = ?'); bindings.push(filter.outcome); }
    if (filter.path) { clauses.push('path LIKE ?'); bindings.push(`%${filter.path}%`); }
    if (filter.reqId) { clauses.push('req_id LIKE ?'); bindings.push(`%${filter.reqId}%`); }

    const where = clauses.join(' AND ');
    const list = this.db.prepare(`
      SELECT id, req_id, created_at, service, service AS module, platform, mode, method,
        path, path AS route, query_summary, status, outcome, cache_status, duration_ms, upstream_ms, client_ip,
        EXISTS (SELECT 1 FROM gateway_error_details WHERE log_id = gateway_logs.id) AS has_detail
      FROM gateway_logs WHERE ${where}
      ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?
    `).all(...bindings, filter.limit, filter.offset);
    const { total } = this.db.prepare(`SELECT COUNT(*) AS total FROM gateway_logs WHERE ${where}`).get(...bindings) as { total: number };
    return { list, total, limit: filter.limit, offset: filter.offset, hasMore: filter.offset + list.length < total };
  }

  getLogDetail(id: number) {
    this.logger.flush();
    return this.logger.errorDetails.read(id);
  }

  cleanupLogs(input: z.infer<typeof logCleanupSchema>): { deleted: number } {
    this.logger.flush();
    if (input.mode === 'all') {
      const deleted = this.db.prepare('DELETE FROM gateway_logs').run().changes;
      return { deleted };
    }
    if (input.mode === 'beforeTime') {
      const deleted = this.db.prepare('DELETE FROM gateway_logs WHERE created_at < ?').run(input.time).changes;
      return { deleted };
    }
    if (input.count === 0) {
      const deleted = this.db.prepare('DELETE FROM gateway_logs').run().changes;
      return { deleted };
    }
    const deleted = this.db.prepare(`
      DELETE FROM gateway_logs WHERE id NOT IN (
        SELECT id FROM gateway_logs ORDER BY id DESC LIMIT ?
      )
    `).run(input.count).changes;
    return { deleted };
  }
}

function approximateP95(agg: { total: number; b100: number; b300: number; b1000: number; b3000: number; bOver: number }): number | null {
  if (agg.total === 0) return null;
  const target = Math.ceil(agg.total * 0.95);
  let acc = agg.b100;
  if (acc >= target) return 100;
  acc += agg.b300;
  if (acc >= target) return 300;
  acc += agg.b1000;
  if (acc >= target) return 1000;
  acc += agg.b3000;
  if (acc >= target) return 3000;
  return 5000;
}
