import type Database from 'better-sqlite3';
import type { Outcome } from '../api/types';
import type { GatewayErrorDetail } from './error-detail';
import { GatewayErrorDetailStore } from './error-detail-store';
import type { SystemConfigService } from '../services/system-config.service';

export type CacheStatus = 'HIT' | 'MISS' | 'BYPASS';

export interface GatewayLogEntry {
  reqId: string;
  createdAt: number;
  service: string;
  platform: string | null;
  mode: 'direct' | 'proxy';
  method: string;
  path: string;
  querySummary: string | null;
  status: number;
  outcome: Outcome;
  cacheStatus: CacheStatus;
  durationMs: number;
  upstreamMs: number | null;
  clientIp: string | null;
  errorDetail?: GatewayErrorDetail;
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const SECRET_QUERY_KEY = /password|passwd|secret|token|authorization|cookie|api.?key|music_u|music_a|music_r|csrf|musickey|musicid|qm_keyst|qqmusic_key|refresh_key|auth_code|encrypted_phone|phone|identifier|openid|unionid|euin/i;

export function sanitizeQuerySummary(rawQuery: string): string | null {
  if (!rawQuery || rawQuery === '?') return null;
  try {
    const params = new URLSearchParams(rawQuery);
    const safe = new URLSearchParams();
    for (const [key, value] of params.entries()) {
      safe.append(key, SECRET_QUERY_KEY.test(key) ? '[REDACTED]' : value.slice(0, 120));
    }
    const text = safe.toString();
    if (!text) return null;
    return text.length > 512 ? text.slice(0, 512) + '…' : text;
  } catch {
    return null;
  }
}

function localTime(ms: number): string {
  const date = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function formatConsoleLine(template: string, entry: GatewayLogEntry): string {
  const map: Record<string, string> = {
    time: localTime(entry.createdAt),
    reqId: entry.reqId.slice(0, 8),
    service: entry.service,
    platform: entry.platform ?? '-',
    mode: entry.mode,
    method: entry.method,
    path: entry.path,
    url: entry.querySummary ? `${entry.path}?${entry.querySummary}` : entry.path,
    status: String(entry.status),
    cache: entry.cacheStatus,
    duration: String(entry.durationMs),
    upstream: entry.upstreamMs === null ? '-' : String(entry.upstreamMs),
    ip: entry.clientIp ?? '',
  };
  return template.replace(/\$\{(time|reqId|service|platform|mode|method|path|url|status|cache|duration|upstream|ip)\}/g,
    (_, key: string) => map[key] ?? '');
}

/**
 * 统一网关日志器：
 * 1. 实时按配置输出结构化控制台日志；
 * 2. 内存队列异步批量写入 SQLite `gateway_logs` 并同步增量更新 `gateway_metrics_hourly`；
 * 3. 进程退出前强制 flush，避免丢日志，同时消除逐请求同步写盘锁竞争。
 */
export class GatewayLogger {
  private queue: GatewayLogEntry[] = [];
  private timer: NodeJS.Timeout | null = null;
  private readonly insertLog: Database.Statement;
  private readonly upsertMetric: Database.Statement;
  private readonly flushTx: Database.Transaction<(items: GatewayLogEntry[]) => void>;

  readonly errorDetails: GatewayErrorDetailStore;

  constructor(
    private readonly db: Database.Database,
    private readonly systemConfig: SystemConfigService,
    private readonly maxBatchSize = 50,
    private readonly flushIntervalMs = 1000,
    private readonly maxQueueSize = 10_000,
  ) {
    this.errorDetails = new GatewayErrorDetailStore(db);
    this.insertLog = db.prepare(`
      INSERT INTO gateway_logs (
        req_id, created_at, service, platform, mode, method, path, query_summary,
        status, outcome, cache_status, duration_ms, upstream_ms, client_ip
      ) VALUES (
        @reqId, @createdAt, @service, @platform, @mode, @method, @path, @querySummary,
        @status, @outcome, @cacheStatus, @durationMs, @upstreamMs, @clientIp
      )
    `);
    this.upsertMetric = db.prepare(`
      INSERT INTO gateway_metrics_hourly (
        hour, service, platform, mode, total, succeeded, failed, input_errors, cancelled,
        cache_hits, cache_misses, duration_sum_ms, b_100, b_300, b_1000, b_3000, b_over
      ) VALUES (
        @hour, @service, @platform, @mode, 1, @succeeded, @failed, @inputErrors, @cancelled,
        @cacheHits, @cacheMisses, @durationMs, @b100, @b300, @b1000, @b3000, @bOver
      )
      ON CONFLICT(hour, service, platform, mode) DO UPDATE SET
        total = total + 1,
        succeeded = succeeded + excluded.succeeded,
        failed = failed + excluded.failed,
        input_errors = input_errors + excluded.input_errors,
        cancelled = cancelled + excluded.cancelled,
        cache_hits = cache_hits + excluded.cache_hits,
        cache_misses = cache_misses + excluded.cache_misses,
        duration_sum_ms = duration_sum_ms + excluded.duration_sum_ms,
        b_100 = b_100 + excluded.b_100,
        b_300 = b_300 + excluded.b_300,
        b_1000 = b_1000 + excluded.b_1000,
        b_3000 = b_3000 + excluded.b_3000,
        b_over = b_over + excluded.b_over
    `);
    this.flushTx = db.transaction((items: GatewayLogEntry[]) => {
      let hasErrorDetails = false;
      for (const item of items) {
        const row = this.insertLog.run(item);
        if (item.errorDetail) {
          this.errorDetails.save(Number(row.lastInsertRowid), item.errorDetail);
          hasErrorDetails = true;
        }
        const hour = Math.floor(item.createdAt / HOUR_MS) * HOUR_MS;
        const failed = ['upstream', 'timeout', 'credentials', 'server'].includes(item.outcome) ? 1 : 0;
        const d = Math.max(0, item.durationMs);
        this.upsertMetric.run({
          hour,
          service: item.service,
          platform: item.platform ?? '',
          mode: item.mode,
          succeeded: item.outcome === 'success' ? 1 : 0,
          failed,
          inputErrors: item.outcome === 'input' ? 1 : 0,
          cancelled: item.outcome === 'cancelled' ? 1 : 0,
          cacheHits: item.cacheStatus === 'HIT' ? 1 : 0,
          cacheMisses: item.cacheStatus === 'MISS' ? 1 : 0,
          durationMs: d,
          b100: d < 100 ? 1 : 0,
          b300: d >= 100 && d < 300 ? 1 : 0,
          b1000: d >= 300 && d < 1000 ? 1 : 0,
          b3000: d >= 1000 && d < 3000 ? 1 : 0,
          bOver: d >= 3000 ? 1 : 0,
        });
      }
      if (hasErrorDetails) this.errorDetails.prune();
    });
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => { this.flush(); }, this.flushIntervalMs).unref();
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.flush();
  }

  record(entry: GatewayLogEntry): void {
    const settings = this.systemConfig.get();
    if (settings.consoleLogEnabled) {
      console.log(formatConsoleLine(settings.consoleLogFormat, entry));
    }
    if (this.queue.length >= this.maxQueueSize) {
      this.flush();
    }
    this.queue.push(entry);
    if (this.queue.length >= this.maxBatchSize) {
      this.flush();
    }
  }

  flush(): number {
    if (this.queue.length === 0) return 0;
    const batch = this.queue;
    this.queue = [];
    try {
      this.flushTx(batch);
      return batch.length;
    } catch (error) {
      console.error('网关日志批量落库失败', error instanceof Error ? error.message : error);
      return 0;
    }
  }

  prune(now = Date.now()): { deletedLogs: number; deletedMetrics: number } {
    this.flush();
    const days = this.systemConfig.get().logRetentionDays;
    const logCutoff = now - days * DAY_MS;
    const metricCutoff = now - Math.max(days, 30) * DAY_MS;
    const deletedLogs = this.db.prepare('DELETE FROM gateway_logs WHERE created_at < ?').run(logCutoff).changes;
    const deletedMetrics = this.db.prepare('DELETE FROM gateway_metrics_hourly WHERE hour < ?').run(metricCutoff).changes;
    this.db.prepare('DELETE FROM credential_changes WHERE created_at < ?').run(now - 90 * DAY_MS);
    return { deletedLogs, deletedMetrics };
  }
}
