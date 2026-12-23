import type Database from 'better-sqlite3';
import { ApiError } from '../api/types';
import type { GatewayErrorDetail } from './error-detail';

const MAX_DETAILS = 200;

export class GatewayErrorDetailStore {
  constructor(private readonly db: Database.Database) {}

  save(id: number, detail: GatewayErrorDetail): void {
    this.db.prepare('INSERT INTO gateway_error_details (log_id, detail) VALUES (?, ?)')
      .run(id, JSON.stringify(detail));
  }

  prune(): void {
    this.db.prepare(`
      DELETE FROM gateway_error_details WHERE log_id < (
        SELECT log_id FROM gateway_error_details ORDER BY log_id DESC LIMIT 1 OFFSET ?
      )
    `).run(MAX_DETAILS - 1);
  }

  read(id: number): GatewayErrorDetail {
    const row = this.db.prepare('SELECT detail FROM gateway_error_details WHERE log_id = ?').get(id) as { detail: string } | undefined;
    if (!row) throw ApiError.notFound('原始错误详情不存在或已清理');
    try {
      return JSON.parse(row.detail) as GatewayErrorDetail;
    } catch {
      throw new ApiError(500, 'server', '原始错误详情解析失败');
    }
  }
}
