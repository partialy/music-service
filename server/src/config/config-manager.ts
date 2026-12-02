import { ConfigRepository } from '../repositories/config.repository';

export const SysConfigKey = {
  ConsoleLogEnabled: 'console_log_enabled',
  ConsoleLogFormat: 'console_log_format',
  LogRetentionDays: 'gateway_log_retention_days',
  CacheEnabled: 'gateway_cache_enabled',
  CacheStaticTtlSec: 'gateway_cache_static_ttl_sec',
  CacheSearchTtlSec: 'gateway_cache_search_ttl_sec',
  CachePlayUrlTtlSec: 'gateway_cache_play_url_ttl_sec',
  CacheDefaultTtlSec: 'gateway_cache_default_ttl_sec',
  RateLimitEnabled: 'gateway_rate_limit_enabled',
  RateLimitMax: 'gateway_rate_limit_max',
  RateLimitWindowMs: 'gateway_rate_limit_window_ms',
} as const;

const defaults = [
  [SysConfigKey.ConsoleLogEnabled, '控制台日志输出', true],
  [SysConfigKey.ConsoleLogFormat, '控制台日志格式', '[${time}] ${reqId} ${service} ${method} ${path} ${status} ${cache} ${duration}ms'],
  [SysConfigKey.LogRetentionDays, '请求日志保留天数', 14],
  [SysConfigKey.CacheEnabled, '响应缓存开关', true],
  [SysConfigKey.CacheStaticTtlSec, '准静态元数据缓存秒数', 900],
  [SysConfigKey.CacheSearchTtlSec, '搜索/详情缓存秒数', 300],
  [SysConfigKey.CachePlayUrlTtlSec, '播放地址缓存秒数', 0],
  [SysConfigKey.CacheDefaultTtlSec, '默认只读缓存秒数', 60],
  [SysConfigKey.RateLimitEnabled, '公开入口限流开关', true],
  [SysConfigKey.RateLimitMax, '限流窗口最大请求数', 300],
  [SysConfigKey.RateLimitWindowMs, '限流时间窗口毫秒', 60000],
] as const;

function decode(value: string): unknown {
  try { return JSON.parse(value) as unknown; } catch { return value; }
}

export class ConfigManager {
  private readonly sysConfigs = new Map<string, unknown>();

  constructor(private readonly repository: ConfigRepository) {
    for (const row of repository.listSys()) this.sysConfigs.set(row.key, decode(row.value));
    for (const [key, name, value] of defaults) {
      if (!this.sysConfigs.has(key)) this.setSysConfig(key, name, value);
    }
  }

  getSysConfig(): ReadonlyMap<string, unknown> {
    return this.sysConfigs;
  }

  setSysConfig<T>(key: string, name: string, value: T): void {
    this.repository.setSys(key, name, JSON.stringify(value));
    this.sysConfigs.set(key, value);
  }

  setSysConfigs(entries: Array<{ key: string; name: string; value: unknown }>): void {
    this.repository.setSysBatch(entries.map((entry) => ({
      key: entry.key, name: entry.name, value: JSON.stringify(entry.value),
    })));
    for (const entry of entries) this.sysConfigs.set(entry.key, entry.value);
  }
}
