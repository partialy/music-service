import type { ServiceId } from '../../config/services';

export interface CachedResponse {
  status: number;
  contentType: string;
  body: Buffer;
  service: ServiceId;
  path: string;
  createdAt: number;
  expiresAt: number;
  sizeBytes: number;
}

export interface CacheStats {
  entries: number;
  maxEntries: number;
  bytesUsed: number;
  maxMemoryBytes: number;
  hits: number;
  misses: number;
  evictions: number;
  hitRate: number;
  byService: Record<string, { entries: number; bytesUsed: number }>;
}

/**
 * 纯内存双上限有界 LRU 缓存（同时限制条目数与总字节占用）。
 * 使用 JS Map 插入顺序维护 LRU：最近命中或写入的键移至队尾，淘汰从队头开始。
 */
export class MemoryLruCache {
  private readonly store = new Map<string, CachedResponse>();
  private bytesUsed = 0;
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(
    private readonly maxEntries: number,
    private readonly maxMemoryBytes: number,
    private readonly now = Date.now,
  ) {}

  get(key: string): { entry: CachedResponse; ttlRemainingSec: number } | null {
    const existing = this.store.get(key);
    if (!existing) {
      this.misses++;
      return null;
    }
    const current = this.now();
    if (existing.expiresAt <= current) {
      this.removeKey(key);
      this.misses++;
      return null;
    }
    // 刷新 LRU 热度位置
    this.store.delete(key);
    this.store.set(key, existing);
    this.hits++;
    const ttlRemainingSec = Math.max(1, Math.ceil((existing.expiresAt - current) / 1000));
    return { entry: existing, ttlRemainingSec };
  }

  set(
    key: string,
    payload: { status: number; contentType: string; body: Buffer; service: ServiceId; path: string },
    ttlSec: number,
  ): boolean {
    if (ttlSec <= 0) return false;
    const sizeBytes = payload.body.byteLength + key.length * 2 + 128;
    // 单条超过总容量 20% 时不入缓存，防止大包清空整个热缓存
    if (sizeBytes > Math.floor(this.maxMemoryBytes * 0.2)) return false;

    if (this.store.has(key)) this.removeKey(key);
    this.evictExpired();

    while (
      this.store.size > 0 &&
      (this.store.size >= this.maxEntries || this.bytesUsed + sizeBytes > this.maxMemoryBytes)
    ) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey === undefined) break;
      this.removeKey(oldestKey);
      this.evictions++;
    }

    if (this.bytesUsed + sizeBytes > this.maxMemoryBytes) return false;
    const current = this.now();
    this.store.set(key, {
      status: payload.status,
      contentType: payload.contentType,
      body: payload.body,
      service: payload.service,
      path: payload.path,
      createdAt: current,
      expiresAt: current + ttlSec * 1000,
      sizeBytes,
    });
    this.bytesUsed += sizeBytes;
    return true;
  }

  purge(filter?: { service?: string; pathPrefix?: string }): number {
    if (!filter?.service && !filter?.pathPrefix) {
      const count = this.store.size;
      this.store.clear();
      this.bytesUsed = 0;
      return count;
    }
    let removed = 0;
    for (const [key, entry] of this.store) {
      if (filter.service && entry.service !== filter.service) continue;
      if (filter.pathPrefix && !entry.path.startsWith(filter.pathPrefix)) continue;
      this.removeKey(key);
      removed++;
    }
    return removed;
  }

  stats(): CacheStats {
    this.evictExpired();
    const byService: Record<string, { entries: number; bytesUsed: number }> = {};
    for (const entry of this.store.values()) {
      const bucket = (byService[entry.service] ??= { entries: 0, bytesUsed: 0 });
      bucket.entries++;
      bucket.bytesUsed += entry.sizeBytes;
    }
    const total = this.hits + this.misses;
    return {
      entries: this.store.size,
      maxEntries: this.maxEntries,
      bytesUsed: this.bytesUsed,
      maxMemoryBytes: this.maxMemoryBytes,
      hits: this.hits,
      misses: this.misses,
      evictions: this.evictions,
      hitRate: total > 0 ? Math.round((this.hits / total) * 1000) / 10 : 0,
      byService,
    };
  }

  private removeKey(key: string): void {
    const existing = this.store.get(key);
    if (!existing) return;
    this.store.delete(key);
    this.bytesUsed = Math.max(0, this.bytesUsed - existing.sizeBytes);
  }

  private evictExpired(): void {
    const current = this.now();
    for (const [key, entry] of this.store) {
      if (entry.expiresAt <= current) this.removeKey(key);
    }
  }
}
