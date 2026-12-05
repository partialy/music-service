import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { z } from 'zod';
import type { NacosRegister } from '../nacos-sdk/index.cjs';

const configSchema = z.object({
  serverList: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1)]),
  namespace: z.string().trim().min(1).optional(),
  serviceConfig: z.object({
    serviceName: z.string().trim().min(1),
    groupName: z.string().trim().min(1).optional(),
    ip: z.string().trim().min(1),
    ephemeral: z.boolean().optional(),
  }),
});

export async function registerToNacos(port: number): Promise<NacosRegister> {
  const configPath = path.resolve(__dirname, '../../nacos-config.json');
  const config = configSchema.parse(JSON.parse(await readFile(configPath, 'utf8')));
  const { NacosRegister: Registrar } = await import('../nacos-sdk/index.cjs');
  const registration = new Registrar({
    ...config,
    serviceConfig: { ...config.serviceConfig, port },
    logger: console,
    manageSignals: false,
  });
  await registration.start();
  return registration;
}
