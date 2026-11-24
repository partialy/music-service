import { Router, raw } from 'express';
import { parseInput } from '../validation';
import { ok } from '../types';
import { SystemConfigService, systemConfigInputSchema, whitelistInputSchema } from '../../services/system-config.service';
import { ConfigService, configInputSchema } from '../../services/config.service';
import {
  iconMimeTypes, maxIconBytes, SiteSettingsService, siteSettingsInputSchema, siteTargetSchema,
  type IconMimeType,
} from '../../services/site-settings.service';
import { ApiError } from '../api-error';
import { ApiCode } from '../codes';
import { RequestLogService, requestLogCleanupSchema, requestLogQuerySchema } from '../../services/request-log.service';
import { FileService, fileIdSchema, fileListQuerySchema, fileMimeTypes, maxFileBytes, selectIconFileSchema,
  type FileMimeType } from '../../services/file.service';
import { MenuService, menuInputSchema } from '../../services/menu.service';
import { DashboardService } from '../../services/dashboard.service';
import { VisitService, visitQuerySchema } from '../../services/visit.service';
import { OperationLogService, operationLogQuerySchema } from '../../services/operation-log.service';
import { DatabaseBackupService } from '../../services/database-backup.service';
import { SystemStatusService } from '../../services/system-status.service';
import { requestRateLimit } from '../../middleware/rate-limit.middleware';
import { UploadSettingsService, uploadSettingsSchema } from '../../services/upload-settings.service';
import { ApiDocsService, apiDocDetailQuerySchema, apiDocsCatalogQuerySchema } from '../../services/api-docs.service';

export function createAdminRoutes(systemConfig: SystemConfigService, configs: ConfigService, siteSettings: SiteSettingsService, requestLogs: RequestLogService, files: FileService, menus: MenuService, dashboard: DashboardService, visits: VisitService, operationLogs: OperationLogService, backups: DatabaseBackupService, status: SystemStatusService, uploadSettings: UploadSettingsService, apiDocs: ApiDocsService): Router {
  const routes = Router();

  routes.get('/system-config', (_req, res) => {
    res.json(ok(systemConfig.get()));
  });

  routes.put('/system-config', (req, res) => {
    const input = parseInput(systemConfigInputSchema, req.body);
    res.json(ok(systemConfig.update(input), '系统配置已保存'));
  });

  routes.get('/system-config/whitelist', (_req, res) => {
    res.json(ok(systemConfig.getWhitelist()));
  });

  routes.post('/system-config/whitelist', (req, res) => {
    const input = parseInput(whitelistInputSchema, req.body);
    res.status(201).json(ok(systemConfig.createRule(input), '白名单规则已创建'));
  });

  routes.put('/system-config/whitelist/:id', (req, res) => {
    const input = parseInput(whitelistInputSchema, req.body);
    res.json(ok(systemConfig.updateRule(String(req.params.id), input), '白名单规则已更新'));
  });

  routes.delete('/system-config/whitelist/:id', (req, res) => {
    systemConfig.deleteRule(String(req.params.id));
    res.json(ok(null, '白名单规则已删除'));
  });

  routes.get('/configs', (_req, res) => {
    res.json(ok(configs.list()));
  });

  routes.post('/configs', (req, res) => {
    const input = parseInput(configInputSchema, req.body);
    const item = configs.create(input);
    res.locals.operationTargetId = item.key;
    res.status(201).json(ok(item, '配置已创建'));
  });

  routes.put('/configs/:key', (req, res) => {
    const input = parseInput(configInputSchema, req.body);
    res.json(ok(configs.update(String(req.params.key), input), '配置已更新'));
  });

  routes.delete('/configs/:key', (req, res) => {
    configs.delete(String(req.params.key));
    res.json(ok(null, '配置已删除'));
  });

  routes.get('/menus', (_req, res) => {
    res.json(ok(menus.list()));
  });

  routes.put('/menus', (req, res) => {
    const input = parseInput(menuInputSchema, req.body);
    res.json(ok(menus.replace(input), '菜单已保存'));
  });

  routes.get('/site-settings', (_req, res) => {
    res.json(ok(siteSettings.get()));
  });

  routes.put('/site-settings', (req, res) => {
    const input = parseInput(siteSettingsInputSchema, req.body);
    res.json(ok(siteSettings.update(input), '站点配置已保存'));
  });

  routes.put('/site-settings/:target/icon', requestRateLimit(20, 60_000), raw({ type: [...iconMimeTypes], limit: maxIconBytes }), async (req, res) => {
    const target = parseInput(siteTargetSchema, req.params.target);
    const mime = req.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!iconMimeTypes.includes(mime as IconMimeType) || !Buffer.isBuffer(req.body)) {
      throw new ApiError(415, ApiCode.ValidationError, '请上传 PNG、JPEG、WebP 或 ICO 图标', { fieldErrors: { icon: ['文件类型无效'] } });
    }
    res.json(ok(await siteSettings.uploadIcon(target, mime as IconMimeType, req.body), '图标已上传'));
  });

  routes.put('/site-settings/:target/icon-file', (req, res) => {
    const target = parseInput(siteTargetSchema, req.params.target);
    const { fileId } = parseInput(selectIconFileSchema, req.body);
    res.json(ok(siteSettings.selectIconFile(target, fileId), '图标已设置'));
  });

  routes.delete('/site-settings/:target/icon', async (req, res) => {
    const target = parseInput(siteTargetSchema, req.params.target);
    res.json(ok(await siteSettings.deleteIcon(target), '图标已删除'));
  });

  routes.get('/request-logs', (req, res) => {
    const query = parseInput(requestLogQuerySchema, req.query);
    res.json(ok(requestLogs.list(query)));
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

  routes.delete('/request-logs', (req, res) => {
    const input = parseInput(requestLogCleanupSchema, req.body);
    res.json(ok(requestLogs.cleanup(input), '请求日志已清理'));
  });

  routes.get('/home', (_req, res) => {
    res.json(ok(dashboard.get()));
  });

  routes.get('/visits', (req, res) => {
    res.json(ok(visits.list(parseInput(visitQuerySchema, req.query))));
  });

  routes.get('/files', (req, res) => {
    res.json(ok(files.list(parseInput(fileListQuerySchema, req.query))));
  });

  routes.get('/upload-settings', (_req, res) => {
    res.json(ok(uploadSettings.get()));
  });

  routes.put('/upload-settings', (req, res) => {
    res.json(ok(uploadSettings.update(parseInput(uploadSettingsSchema, req.body)), '上传设置已保存'));
  });

  routes.post('/files', requestRateLimit(20, 60_000), raw({ type: () => true, limit: maxFileBytes }), async (req, res) => {
    const mime = req.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase();
    if (!fileMimeTypes.includes(mime as FileMimeType) || !Buffer.isBuffer(req.body)) {
      throw new ApiError(415, ApiCode.ValidationError, '不支持的文件类型', { fieldErrors: { file: ['只支持 PNG、JPEG、WebP、ICO、GIF、PDF'] } });
    }
    const encodedName = req.get('x-file-name');
    let name: string;
    try { name = encodedName ? decodeURIComponent(encodedName) : ''; }
    catch { throw new ApiError(400, ApiCode.ValidationError, '文件名编码无效', { fieldErrors: { name: ['文件名编码无效'] } }); }
    const item = await files.upload(name, mime as FileMimeType, req.body);
    res.locals.operationTargetId = item.id;
    res.status(201).json(ok(item, '文件已上传'));
  });

  routes.delete('/files/:id', (req, res) => {
    files.archive(parseInput(fileIdSchema, req.params.id));
    res.json(ok(null, '文件已归档'));
  });

  routes.put('/files/:id/restore', (req, res) => {
    files.restore(parseInput(fileIdSchema, req.params.id));
    res.json(ok(null, '文件已恢复'));
  });

  routes.delete('/files/:id/permanent', async (req, res) => {
    await files.deletePermanently(parseInput(fileIdSchema, req.params.id));
    res.json(ok(null, '文件已永久删除'));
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
