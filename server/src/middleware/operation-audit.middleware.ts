import type { RequestHandler } from 'express';
import { OperationLogService } from '../services/operation-log.service';

interface OperationDescriptor {
  module: string;
  action: 'create' | 'update' | 'delete' | 'export';
  targetType: string;
  targetId?: string;
  summary: string;
  changedFields?: string[];
}

function describe(method: string, path: string): OperationDescriptor | null {
  if (method === 'POST' && path === '/backups/database') {
    return { module: '数据库备份', action: 'export', targetType: 'database', summary: '导出 SQLite 数据库备份' };
  }
  if (method === 'PUT' && path === '/system-config') {
    return {
      module: '网关配置', action: 'update', targetType: 'sys_config', summary: '修改网关缓存、日志与限流配置',
      changedFields: ['consoleLogEnabled', 'logRetentionDays', 'cacheEnabled', 'cacheStaticTtlSec', 'cacheSearchTtlSec', 'cachePlayUrlTtlSec', 'rateLimitEnabled', 'rateLimitMax'],
    };
  }
  if (method === 'POST' && path === '/cache/purge') {
    return { module: '缓存管理', action: 'delete', targetType: 'cache', summary: '手动清理网关响应缓存' };
  }
  if (method === 'DELETE' && path === '/gateway/logs') {
    return { module: '请求日志', action: 'delete', targetType: 'gateway_logs', summary: '清理网关请求日志' };
  }
  const cred = /^\/credentials\/([^/]+)$/.exec(path);
  if (cred && (method === 'PUT' || method === 'DELETE')) {
    return {
      module: '平台凭据',
      action: method === 'PUT' ? 'update' : 'delete',
      targetType: 'credential',
      targetId: cred[1],
      summary: method === 'PUT' ? `保存平台托管 Cookie (${cred[1]})` : `禁用平台托管 Cookie (${cred[1]})`,
    };
  }
  return null;
}

export function operationAuditMiddleware(service: OperationLogService): RequestHandler {
  return (req, res, next) => {
    const descriptor = describe(req.method, req.path);
    if (!descriptor) return next();
    const start = performance.now();
    res.once('finish', () => {
      if (res.statusCode < 200 || res.statusCode >= 400) return;
      try {
        service.record({
          actor: { type: 'system', name: '控制台' },
          module: descriptor.module, action: descriptor.action,
          targetType: descriptor.targetType, targetId: res.locals.operationTargetId ?? descriptor.targetId,
          summary: descriptor.summary, changedFields: descriptor.changedFields, ip: req.ip,
          durationMs: performance.now() - start,
        });
      } catch (error) {
        console.error('写入操作审计日志失败', error);
      }
    });
    next();
  };
}
