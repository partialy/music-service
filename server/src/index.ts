import { createApp, type AppServices } from './app';
import { ConfigManager } from './config/config-manager';
import { loadConfig } from './config/env';
import { buildServiceRegistry } from './config/services';
import { openDatabase } from './db/database';
import { MemoryLruCache } from './gateway/cache/memory-lru';
import { Singleflight } from './gateway/cache/singleflight';
import { ServiceGuardRegistry } from './gateway/resilience/circuit-breaker';
import { ServiceHealthMonitor } from './gateway/resilience/health-monitor';
import { registerToNacos } from './nacos-registration';
import { GatewayLogger } from './observability/logger';
import { GatewayMetricsService } from './observability/metrics';
import { ConfigRepository } from './repositories/config.repository';
import { OperationLogRepository } from './repositories/operation-log.repository';
import { ApiDocsService } from './services/api-docs.service';
import { DatabaseBackupService } from './services/database-backup.service';
import { OperationLogService } from './services/operation-log.service';
import { SystemConfigService } from './services/system-config.service';
import { SystemStatusService } from './services/system-status.service';

export function buildServices(
  config: ReturnType<typeof loadConfig>,
  db: ReturnType<typeof openDatabase>,
): AppServices {
  const services = buildServiceRegistry(config);
  const configManager = new ConfigManager(new ConfigRepository(db));
  const systemConfig = new SystemConfigService(configManager, config);
  const operationLogs = new OperationLogService(new OperationLogRepository(db));
  const backups = new DatabaseBackupService(db);
  const status = new SystemStatusService(db, config.sqlitePath);
  const apiDocs = new ApiDocsService();

  const cache = new MemoryLruCache(config.cacheMaxEntries, config.cacheMaxMemoryBytes);
  const singleflight = new Singleflight();
  const guards = new ServiceGuardRegistry();
  for (const svc of services) {
    guards.register(svc.id, { maxConcurrency: svc.maxConcurrency });
  }
  const healthMonitor = new ServiceHealthMonitor(services, guards, 15_000);
  const logger = new GatewayLogger(db, systemConfig);
  const metrics = new GatewayMetricsService(db, logger);

  return {
    services,
    systemConfig,
    operationLogs,
    backups,
    status,
    apiDocs,
    cache,
    singleflight,
    guards,
    healthMonitor,
    logger,
    metrics,
  };
}

function main(): void {
  const config = loadConfig();
  const db = openDatabase(config.sqlitePath, config.nodeEnv !== 'production');
  const appServices = buildServices(config, db);
  appServices.logger.start();
  appServices.healthMonitor.start();

  const app = createApp(config, appServices, db);

  const prune = () => {
    try {
      appServices.logger.prune();
    } catch {
      console.error('Unable to prune gateway logs');
    }
  };
  prune();
  const timer = setInterval(prune, 3_600_000).unref();

  let registration: Promise<Awaited<ReturnType<typeof registerToNacos>> | undefined> | undefined;
  let stopping = false;
  const server = app.listen(config.port, config.host, () => {
    console.log(`music-gateway 已启动，监听 ${config.host}:${config.port}`);
    if (config.regToNacos && !stopping) {
      registration = registerToNacos(config.port).catch((error) => {
        console.error('Nacos 注册失败，HTTP 服务继续运行', error);
        return undefined;
      });
    }
  });

  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    appServices.healthMonitor.stop();
    appServices.logger.stop();
    try {
      await (await registration)?.stop();
    } catch (error) {
      console.error('Nacos 注销失败', error);
    } finally {
      server.close(() => {
        appServices.logger.flush();
        db.close();
        if (config.regToNacos) process.exit(process.exitCode ?? 0);
      });
    }
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error('music-gateway 启动失败', error);
    process.exitCode = 1;
  }
}
