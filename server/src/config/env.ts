import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  MUSIC_WY_URL: z.url().default('http://127.0.0.1:3203'),
  MUSIC_WY_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_KG_LITE_URL: z.url().default('http://127.0.0.1:3204'),
  MUSIC_KG_LITE_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_KG_URL: z.url().default('http://127.0.0.1:3202'),
  MUSIC_KG_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_GO_URL: z.url().default('http://127.0.0.1:3201'),
  MUSIC_GO_TOKEN: z.string().min(16).optional(),
  MUSIC_GO_TIMEOUT_MS: z.coerce.number().int().min(1000).max(120000).default(30000),
  MUSIC_GO_MAX_RESPONSE_BYTES: z.coerce.number().int().min(1024).max(134217728).default(33554432),
  MUSIC_ADMIN_TOKEN: z.string().min(16).optional(),
  ADMIN_USERNAME: z.string().trim().min(1).max(128).default('admin'),
  ADMIN_PASSWORD: z.preprocess(value => value === '' ? undefined : value, z.string().min(12).max(1024).optional()),
  HOST: z.string().default('127.0.0.1'),
  ADMIN_DIR: z.string().default(path.resolve(__dirname, '../../../admin/dist')),
  DATA_DIR: z.string().default(path.resolve(__dirname, '../../data')),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1).max(120000).default(15000),
  COOKIE_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3200),
  REG_TO_NACOS: z.stringbool({ truthy: ['true', '1'], falsy: ['false', '0'] }).default(false),
  SQLITE_PATH: z.string().min(1).optional(),
  ADMIN_ORIGIN: z.url().default('http://127.0.0.1:5200'),
  TRUSTED_PROXIES: z.string().default(''),
});

export type AppConfig = {
  musicWyUrl: string;
  musicWyTimeoutMs: number;
  musicKgLiteUrl: string;
  musicKgLiteTimeoutMs: number;
  musicKgUrl: string;
  musicKgTimeoutMs: number;
  musicGoUrl: string;
  musicGoToken?: string;
  musicGoTimeoutMs: number;
  musicGoMaxResponseBytes: number;
  musicAdminToken?: string;
  adminUsername?: string;
  adminPassword?: string;
  host: string;
  adminDir: string;
  upstreamTimeoutMs: number;
  cookieKey?: string;
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  regToNacos: boolean;
  sqlitePath: string;
  adminOrigin: string;
  trustedProxies: string;
};

export function loadConfig(env = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const names = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(`环境变量配置无效：${[...new Set(names)].join('、')}`);
  }

  return {
    musicWyUrl: parsed.data.MUSIC_WY_URL.replace(/\/$/, ''),
    musicWyTimeoutMs: parsed.data.MUSIC_WY_TIMEOUT_MS,
    musicKgLiteUrl: parsed.data.MUSIC_KG_LITE_URL.replace(/\/$/, ''),
    musicKgLiteTimeoutMs: parsed.data.MUSIC_KG_LITE_TIMEOUT_MS,
    musicKgUrl: parsed.data.MUSIC_KG_URL.replace(/\/$/, ''),
    musicKgTimeoutMs: parsed.data.MUSIC_KG_TIMEOUT_MS,
    musicGoUrl: parsed.data.MUSIC_GO_URL.replace(/\/$/, ''),
    musicGoToken: parsed.data.MUSIC_GO_TOKEN,
    musicGoTimeoutMs: parsed.data.MUSIC_GO_TIMEOUT_MS,
    musicGoMaxResponseBytes: parsed.data.MUSIC_GO_MAX_RESPONSE_BYTES,
    musicAdminToken: parsed.data.MUSIC_ADMIN_TOKEN,
    adminUsername: parsed.data.ADMIN_USERNAME,
    adminPassword: parsed.data.ADMIN_PASSWORD,
    host: parsed.data.HOST,
    adminDir: path.resolve(parsed.data.ADMIN_DIR),
    upstreamTimeoutMs: parsed.data.UPSTREAM_TIMEOUT_MS,
    cookieKey: parsed.data.COOKIE_ENCRYPTION_KEY,
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    regToNacos: parsed.data.REG_TO_NACOS,
    sqlitePath: path.resolve(parsed.data.SQLITE_PATH ?? path.join(parsed.data.DATA_DIR, 'music-service.db')),
    adminOrigin: parsed.data.ADMIN_ORIGIN.replace(/\/$/, ''),
    trustedProxies: parsed.data.TRUSTED_PROXIES.trim(),
  };
}
