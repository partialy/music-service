import { z } from 'zod';
import { ConfigManager, SysConfigKey } from '../config/config-manager';
import type { AppConfig } from '../config/env';

export const gatewayConfigInputSchema = z.strictObject({
  consoleLogEnabled: z.boolean(),
  consoleLogFormat: z.string().min(1).max(500),
  logRetentionDays: z.number().int().min(1).max(365),
  cacheEnabled: z.boolean(),
  cacheStaticTtlSec: z.number().int().min(0).max(86400),
  cacheSearchTtlSec: z.number().int().min(0).max(86400),
  cachePlayUrlTtlSec: z.number().int().min(0).max(600),
  cacheDefaultTtlSec: z.number().int().min(0).max(86400),
  rateLimitEnabled: z.boolean(),
  rateLimitMax: z.number().int().min(10).max(100000),
  rateLimitWindowMs: z.number().int().min(1000).max(3600000),
});

export type GatewayConfigData = z.infer<typeof gatewayConfigInputSchema>;

function numOr(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function strOr(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

export class SystemConfigService {
  constructor(
    private readonly manager: ConfigManager,
    private readonly envConfig?: Pick<AppConfig, 'cacheEnabled' | 'gatewayRateLimitMax' | 'gatewayRateLimitWindowMs'>,
  ) {}

  get(): GatewayConfigData {
    const config = this.manager.getSysConfig();
    return {
      consoleLogEnabled: boolOr(config.get(SysConfigKey.ConsoleLogEnabled), true),
      consoleLogFormat: strOr(
        config.get(SysConfigKey.ConsoleLogFormat),
        '[${time}] ${reqId} ${service} ${method} ${path} ${status} ${cache} ${duration}ms',
      ),
      logRetentionDays: numOr(config.get(SysConfigKey.LogRetentionDays), 14),
      cacheEnabled: boolOr(config.get(SysConfigKey.CacheEnabled), this.envConfig?.cacheEnabled ?? true),
      cacheStaticTtlSec: numOr(config.get(SysConfigKey.CacheStaticTtlSec), 900),
      cacheSearchTtlSec: numOr(config.get(SysConfigKey.CacheSearchTtlSec), 300),
      cachePlayUrlTtlSec: numOr(config.get(SysConfigKey.CachePlayUrlTtlSec), 0),
      cacheDefaultTtlSec: numOr(config.get(SysConfigKey.CacheDefaultTtlSec), 60),
      rateLimitEnabled: boolOr(config.get(SysConfigKey.RateLimitEnabled), true),
      rateLimitMax: numOr(config.get(SysConfigKey.RateLimitMax), this.envConfig?.gatewayRateLimitMax ?? 300),
      rateLimitWindowMs: numOr(config.get(SysConfigKey.RateLimitWindowMs), this.envConfig?.gatewayRateLimitWindowMs ?? 60000),
    };
  }

  update(input: GatewayConfigData): GatewayConfigData {
    this.manager.setSysConfigs([
      { key: SysConfigKey.ConsoleLogEnabled, name: '控制台日志输出', value: input.consoleLogEnabled },
      { key: SysConfigKey.ConsoleLogFormat, name: '控制台日志格式', value: input.consoleLogFormat },
      { key: SysConfigKey.LogRetentionDays, name: '请求日志保留天数', value: input.logRetentionDays },
      { key: SysConfigKey.CacheEnabled, name: '响应缓存开关', value: input.cacheEnabled },
      { key: SysConfigKey.CacheStaticTtlSec, name: '准静态元数据缓存秒数', value: input.cacheStaticTtlSec },
      { key: SysConfigKey.CacheSearchTtlSec, name: '搜索/详情缓存秒数', value: input.cacheSearchTtlSec },
      { key: SysConfigKey.CachePlayUrlTtlSec, name: '播放地址缓存秒数', value: input.cachePlayUrlTtlSec },
      { key: SysConfigKey.CacheDefaultTtlSec, name: '默认只读缓存秒数', value: input.cacheDefaultTtlSec },
      { key: SysConfigKey.RateLimitEnabled, name: '公开入口限流开关', value: input.rateLimitEnabled },
      { key: SysConfigKey.RateLimitMax, name: '限流窗口最大请求数', value: input.rateLimitMax },
      { key: SysConfigKey.RateLimitWindowMs, name: '限流时间窗口毫秒', value: input.rateLimitWindowMs },
    ]);
    return this.get();
  }
}
