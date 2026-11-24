import path from 'node:path';
import { z } from 'zod';

const schema = z.object({
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATA_DIR: z.string().default(path.resolve(__dirname, '../data')),
  ADMIN_DIR: z.string().default(path.resolve(__dirname, '../../admin/dist')),
  COOKIE_ENCRYPTION_KEY: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  UPSTREAM_TIMEOUT_MS: z.coerce.number().int().positive().max(120000).default(15000),
});
export type Config = z.infer<typeof schema>;
export function loadConfig(env = process.env): Config {
  return schema.parse(env);
}
