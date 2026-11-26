import { pruneOperations } from './modules/observability/log';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { openDatabase } from './db/database';
import { ConfigRepository } from './repositories/config.repository';
import { ConfigManager } from './config/config-manager';
import { SystemConfigService } from './services/system-config.service';
import { ConfigService } from './services/config.service';
import { SiteSettingsService } from './services/site-settings.service';
import { RequestLogRepository } from './repositories/request-log.repository';
import { RequestLogService } from './services/request-log.service';
import { FileRepository } from './repositories/file.repository';
import { FileService } from './services/file.service';
import { MenuRepository } from './repositories/menu.repository';
import { MenuService } from './services/menu.service';
import { VisitRepository } from './repositories/visit.repository';
import { VisitService } from './services/visit.service';
import { DashboardService } from './services/dashboard.service';
import { OperationLogRepository } from './repositories/operation-log.repository';
import { OperationLogService } from './services/operation-log.service';
import { DatabaseBackupService } from './services/database-backup.service';
import { SystemStatusService } from './services/system-status.service';
import { DictionaryRepository } from './repositories/dictionary.repository';
import { DictionaryService } from './services/dictionary.service';
import { UploadSettingsService } from './services/upload-settings.service';
import { ApiDocsService } from './services/api-docs.service';
import { registerToNacos } from './nacos-registration';

export function buildServices(config: ReturnType<typeof loadConfig>, db: ReturnType<typeof openDatabase>) {
  const configManager = new ConfigManager(new ConfigRepository(db));
  const systemConfig = new SystemConfigService(configManager, db);
  const configs = new ConfigService(configManager);
  const uploadSettings = new UploadSettingsService(configManager);
  const files = new FileService(new FileRepository(db), configManager, uploadSettings);
  const siteSettings = new SiteSettingsService(configManager, files);
  const requestLogs = new RequestLogService(new RequestLogRepository(db));
  const menus = new MenuService(new MenuRepository(db));
  const visits = new VisitService(new VisitRepository(db));
  const operationLogs = new OperationLogService(new OperationLogRepository(db));
  const backups = new DatabaseBackupService(db);
  const status = new SystemStatusService(db, config.sqlitePath);
  const dictionaries = new DictionaryService(new DictionaryRepository(db));
  const dashboard = new DashboardService(visits, requestLogs);
  const apiDocs = new ApiDocsService();
  return {
    systemConfig, configs, siteSettings, requestLogs, files, menus, visits, dashboard,
    operationLogs, backups, status, dictionaries, uploadSettings, apiDocs,
  };
}

function main(): void {
  const config = loadConfig();
  const db = openDatabase(config.sqlitePath, config.nodeEnv !== 'production');
  const app = createApp(config, buildServices(config, db), db);
  const prune = () => {
    try { pruneOperations(db); } catch { console.error('Unable to prune music logs'); }
  };
  prune();
  const timer = setInterval(prune, 3600000).unref();
  let registration: Promise<Awaited<ReturnType<typeof registerToNacos>> | undefined> | undefined;
  let stopping = false;
  const server = app.listen(config.port, config.host, () => {
    console.log(`server 已启动，端口 ${config.port}`);
    if (config.regToNacos && !stopping) {
      registration = registerToNacos(config.port).catch(error => {
        console.error('Nacos 注册失败，HTTP 服务继续运行', error);
        return undefined;
      });
    }
  });
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    clearInterval(timer);
    try {
      await (await registration)?.stop();
    } catch (error) {
      console.error('Nacos 注销失败', error);
    } finally {
      server.close(() => {
        db.close();
        // Nacos SDK 2.6 关闭客户端后仍可能等待当前心跳定时器结束。
        if (config.regToNacos) process.exit(process.exitCode ?? 0);
      });
    }
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
}

if (require.main === module) try {
  main();
} catch (error) {
  console.error('server 启动失败', error);
  process.exitCode = 1;
}
