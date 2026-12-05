import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

function parseOriginList(raw: unknown): string[] {
  if (raw === undefined || raw === null) return [];
  const text = String(raw).trim();
  if (!text) return [];
  let items: string[];
  if (text.startsWith('[')) {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed) || !parsed.every((v) => typeof v === 'string')) {
      throw new Error('ADMIN_EMBED_ALLOW_ORIGINS 必须是字符串数组');
    }
    items = parsed;
  } else {
    items = text.split(',');
  }
  const normalized: string[] = [];
  for (const entry of items) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const url = new URL(trimmed);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      throw new Error(`无效的嵌入白名单 Origin：${trimmed}`);
    }
    if (!normalized.includes(url.origin)) normalized.push(url.origin);
  }
  return normalized;
}

const envSchema = z.object({
  MUSIC_WY_URL: z.url().default('http://127.0.0.1:3203'),
  MUSIC_WY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_KG_LITE_URL: z.url().default('http://127.0.0.1:3204'),
  MUSIC_KG_LITE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_KG_URL: z.url().default('http://127.0.0.1:3202'),
  MUSIC_KG_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_QQ_URL: z.url().default('http://127.0.0.1:3205'),
  MUSIC_QQ_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_GO_URL: z.url().default('http://127.0.0.1:3201'),
  MUSIC_GO_TOKEN: z.string().min(16).optional(),
  MUSIC_GO_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_GO_MAX_RESPONSE_BYTES: z.coerce.number().int().min(1024).max(134217728).default(33554432),
  HOST: z.string().default('127.0.0.1'),
  ADMIN_DIR: z.string().default(path.resolve(__dirname, '../../../admin/dist')),
  DATA_DIR: z.string().default(path.resolve(__dirname, '../../data')),
  COOKIE_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3200),
  REG_TO_NACOS: z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] }).default(false),
  SQLITE_PATH: z.string().min(1).optional(),
  TRUSTED_PROXIES: z.string().default(''),
  ADMIN_EMBED_ALLOW_ORIGINS: z.string().default(''),
  ADMIN_EMBED_ALLOW_DIRECT: z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] }).default(false),
  CACHE_ENABLED: z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] }).default(true),
  CACHE_MAX_ENTRIES: z.coerce.number().int().min(100).max(200000).default(4000),
  CACHE_MAX_MEMORY_MB: z.coerce.number().int().min(8).max(2048).default(128),
  GATEWAY_MAX_CONCURRENT_PER_SERVICE: z.coerce.number().int().min(1).max(1000).default(32),
  GATEWAY_RATE_LIMIT_MAX: z.coerce.number().int().min(0).max(100000).default(300),
  GATEWAY_RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
});

export type AppConfig = {
  musicWyUrl: string;
  musicWyTimeoutMs: number;
  musicKgLiteUrl: string;
  musicKgLiteTimeoutMs: number;
  musicKgUrl: string;
  musicKgTimeoutMs: number;
  musicQqUrl: string;
  musicQqTimeoutMs: number;
  musicGoUrl: string;
  musicGoToken?: string;
  musicGoTimeoutMs: number;
  musicGoMaxResponseBytes: number;
  host: string;
  adminDir: string;
  cookieKey?: string;
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  regToNacos: boolean;
  sqlitePath: string;
  trustedProxies: string;
  adminEmbedAllowOrigins: string[];
  adminEmbedAllowDirect: boolean;
  cacheEnabled: boolean;
  cacheMaxEntries: number;
  cacheMaxMemoryBytes: number;
  gatewayMaxConcurrentPerService: number;
  gatewayRateLimitMax: number;
  gatewayRateLimitWindowMs: number;
};

export function loadConfig(env = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(`环境变量配置无效：${[...new Set(names)].join('、')}`);
  }
  const allowOrigins = parseOriginList(parsed.data.ADMIN_EMBED_ALLOW_ORIGINS);
  // 生产环境强制不允许浏览器顶层直接访问管理面板
  const allowDirect = parsed.data.NODE_ENV !== 'production' && parsed.data.ADMIN_EMBED_ALLOW_DIRECT;

  return {
    musicWyUrl: parsed.data.MUSIC_WY_URL.replace(/\/$/, ''),
    musicWyTimeoutMs: parsed.data.MUSIC_WY_TIMEOUT_MS,
    musicKgLiteUrl: parsed.data.MUSIC_KG_LITE_URL.replace(/\/$/, ''),
    musicKgLiteTimeoutMs: parsed.data.MUSIC_KG_LITE_TIMEOUT_MS,
    musicKgUrl: parsed.data.MUSIC_KG_URL.replace(/\/$/, ''),
    musicKgTimeoutMs: parsed.data.MUSIC_KG_TIMEOUT_MS,
    musicQqUrl: parsed.data.MUSIC_QQ_URL.replace(/\/$/, ''),
    musicQqTimeoutMs: parsed.data.MUSIC_QQ_TIMEOUT_MS,
    musicGoUrl: parsed.data.MUSIC_GO_URL.replace(/\/$/, ''),
    musicGoToken: parsed.data.MUSIC_GO_TOKEN,
    musicGoTimeoutMs: parsed.data.MUSIC_GO_TIMEOUT_MS,
    musicGoMaxResponseBytes: parsed.data.MUSIC_GO_MAX_RESPONSE_BYTES,
    host: parsed.data.HOST,
    adminDir: path.resolve(parsed.data.ADMIN_DIR),
    cookieKey: parsed.data.COOKIE_ENCRYPTION_KEY,
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    regToNacos: parsed.data.REG_TO_NACOS,
    sqlitePath: path.resolve(parsed.data.SQLITE_PATH ?? path.join(parsed.data.DATA_DIR, 'music-service.db')),
    trustedProxies: parsed.data.TRUSTED_PROXIES.trim(),
    adminEmbedAllowOrigins: allowOrigins,
    adminEmbedAllowDirect: allowDirect,
    cacheEnabled: parsed.data.CACHE_ENABLED,
    cacheMaxEntries: parsed.data.CACHE_MAX_ENTRIES,
    cacheMaxMemoryBytes: parsed.data.CACHE_MAX_MEMORY_MB * 1024 * 1024,
    gatewayMaxConcurrentPerService: parsed.data.GATEWAY_MAX_CONCURRENT_PER_SERVICE,
    gatewayRateLimitMax: parsed.data.GATEWAY_RATE_LIMIT_MAX,
    gatewayRateLimitWindowMs: parsed.data.GATEWAY_RATE_LIMIT_WINDOW_MS,
  };
}
