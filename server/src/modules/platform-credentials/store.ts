import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { ApiError } from '../../api/types';
import { cookieMap, type Cookies } from '../music/types';

interface Row { platform: string; adapter: string; sealed: string; enabled: number; updated_at: number }
export class CredentialStore {
  private readonly key?: Buffer;
  constructor(private readonly db: Database.Database, key?: string) {
    if (key) this.key = Buffer.from(key, 'hex');
  }
  list() {
    return this.db.prepare('SELECT platform, adapter, enabled, updated_at FROM credentials ORDER BY platform, adapter').all();
  }
  save(platform: string, adapter: string, cookie: string): void {
    if (!this.key) throw new ApiError(503, 'credentials', 'Cookie encryption key is not configured');
    const cookies = cookieMap(cookie);
    if (!Object.keys(cookies).length) throw new ApiError(400, 'input', 'Invalid Cookie');
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    cipher.setAAD(Buffer.from(JSON.stringify([platform, adapter])));
    const body = Buffer.concat([cipher.update(JSON.stringify(cookies)), cipher.final()]);
    const sealed = Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64');
    const now = Date.now();
    this.db.transaction(() => {
      this.db.prepare('INSERT INTO credentials VALUES (?, ?, ?, 1, ?) ON CONFLICT(platform, adapter) DO UPDATE SET sealed=excluded.sealed, enabled=1, updated_at=excluded.updated_at')
        .run(platform, adapter, sealed, now);
      this.audit(platform, adapter, 'save', now);
    })();
  }
  disable(platform: string, adapter: string): void {
    const now = Date.now();
    this.db.transaction(() => {
      const change = this.db.prepare('UPDATE credentials SET enabled=0, updated_at=? WHERE platform=? AND adapter=? AND enabled=1')
        .run(now, platform, adapter);
      if (change.changes) this.audit(platform, adapter, 'disable', now);
    })();
  }
  read(platform: string, adapter: string): Cookies {
    const row = this.db.prepare("SELECT * FROM credentials WHERE platform=? AND adapter IN (?, '') ORDER BY (adapter = ?) DESC LIMIT 1")
      .get(platform, adapter, adapter) as Row | undefined;
    if (!row?.enabled || !this.key) throw new ApiError(503, 'credentials', 'Managed Cookie is unavailable');
    try {
      const sealed = Buffer.from(row.sealed, 'base64');
      const decipher = createDecipheriv('aes-256-gcm', this.key, sealed.subarray(0, 12));
      decipher.setAAD(Buffer.from(JSON.stringify([row.platform, row.adapter])));
      decipher.setAuthTag(sealed.subarray(12, 28));
      return cookieMap(JSON.parse(Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]).toString('utf8')));
    } catch {
      throw new ApiError(503, 'credentials', 'Managed Cookie could not be decrypted');
    }
  }
  private audit(platform: string, adapter: string, action: string, now: number) {
    this.db.prepare('INSERT INTO credential_changes(platform, adapter, action, created_at) VALUES (?, ?, ?, ?)')
      .run(platform, adapter, action, now);
  }
}
