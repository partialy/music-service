import { Router } from 'express';
import { ApiDocsService, apiDocDetailQuerySchema, apiDocsCatalogQuerySchema } from '../../services/api-docs.service';
import { DatabaseBackupService } from '../../services/database-backup.service';
import { OperationLogService, operationLogQuerySchema } from '../../services/operation-log.service';
import { gatewayConfigInputSchema, SystemConfigService } from '../../services/system-config.service';
import { SystemStatusService } from '../../services/system-status.service';
import { ok } from '../types';
import { parseInput } from '../validation';

export function createAdminRoutes(
  systemConfig: SystemConfigService,
  operationLogs: OperationLogService,
  backups: DatabaseBackupService,
  status: SystemStatusService,
  apiDocs: ApiDocsService,
): Router {
  const routes = Router();

  routes.get('/system-config', (_req, res) => {
    res.json(ok(systemConfig.get()));
  });

  routes.put('/system-config', (req, res) => {
    const input = parseInput(gatewayConfigInputSchema, req.body);
    res.json(ok(systemConfig.update(input), '网关配置已保存'));
  });

  routes.get('/operation-logs', (req, res) => {
    res.json(ok(operationLogs.list(parseInput(operationLogQuerySchema, req.query))));
  });

  routes.get('/system-status', async (_req, res) => {
    res.json(ok(await status.get()));
  });

  routes.post('/backups/database', async (_req, res, next) => {
    const backup = await backups.create();
    res.download(backup.filePath, backup.fileName, { headers: { 'Cache-Control': 'no-store' } }, (error) => {
      void backups.remove(backup.filePath).catch((cleanupError) => console.error('备份临时文件清理失败', cleanupError));
      if (error && !res.headersSent) next(error);
    });
  });

  routes.get('/api-docs', (req, res) => {
    const { search } = parseInput(apiDocsCatalogQuerySchema, req.query);
    res.json(ok(apiDocs.getCatalog(search)));
  });

  routes.get('/api-docs/detail', (req, res) => {
    const { docPath } = parseInput(apiDocDetailQuerySchema, req.query);
    res.json(ok(apiDocs.getDetail(docPath)));
  });

  routes.get('/api-docs/export', (_req, res) => {
    res.json(ok(apiDocs.exportMarkdown()));
  });

  return routes;
}
