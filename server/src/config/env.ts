import 'dotenv/config';
import path from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  HOST: z.string().default('127.0.0.1'),
  ADMIN_DIR: z.string().default(path.resolve(__dirname, '../../../admin/dist')),
  DATA_DIR: z.string().default(path.resolve(__dirname, '../../data')),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().min(1).max(120000).default(15000),
  COOKIE_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3200),
  SQLITE_PATH: z.string().min(1).optional(),
  ADMIN_ORIGIN: z.url().default('http://127.0.0.1:5200'),
  TRUSTED_PROXIES: z.string().default(''),
});

export type AppConfig = {
  host: string;
  adminDir: string;
  upstreamTimeoutMs: number;
  cookieKey?: string;
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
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
    host: parsed.data.HOST,
    adminDir: path.resolve(parsed.data.ADMIN_DIR),
    upstreamTimeoutMs: parsed.data.UPSTREAM_TIMEOUT_MS,
    cookieKey: parsed.data.COOKIE_ENCRYPTION_KEY,
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    sqlitePath: path.resolve(parsed.data.SQLITE_PATH ?? path.join(parsed.data.DATA_DIR, 'music-service.db')),
    adminOrigin: parsed.data.ADMIN_ORIGIN.replace(/\/$/, ''),
    trustedProxies: parsed.data.TRUSTED_PROXIES.trim(),
  };
}
