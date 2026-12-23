import { request } from './client';
import type { ApiResponse } from './types';

export interface GatewayConfigData {
  consoleLogEnabled: boolean;
  consoleLogFormat: string;
  logRetentionDays: number;
  cacheEnabled: boolean;
  cacheStaticTtlSec: number;
  cacheSearchTtlSec: number;
  cachePlayUrlTtlSec: number;
  cacheDefaultTtlSec: number;
  rateLimitEnabled: boolean;
  rateLimitMax: number;
  rateLimitWindowMs: number;
}

export interface EmbedConfigData {
  allowOrigins: string[];
  allowDirect: boolean;
}

export interface ServiceGuardSnapshot {
  service: string;
  state: 'closed' | 'open' | 'half_open';
  inFlight: number;
  maxConcurrency: number;
  consecutiveFailures: number;
  openUntil: number | null;
  totalRejected: number;
}

export interface ServiceHealthStatus {
  id: 'kg' | 'kg-lite' | 'wy' | 'qq' | 'lib';
  label: string;
  protocol: 'http' | 'go-rpc';
  available: boolean;
  latencyMs: number | null;
  checkedAt: number | null;
  version: string;
  upstream: string;
  mountPrefixes: string[];
  proxyPrefixes: string[];
  guard?: ServiceGuardSnapshot;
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

export interface GatewayOverview {
  total: number;
  succeeded: number;
  failed: number;
  inputErrors: number;
  cancelled: number;
  cacheHits: number;
  cacheMisses: number;
  cacheHitRate: number;
  avgMs: number | null;
  p95Ms: number | null;
  errorRate: number;
  successRate: number | null;
  latencyBuckets: {
    lt100: number;
    lt300: number;
    lt1000: number;
    lt3000: number;
    gte3000: number;
  };
  trend: Array<{
    hour: number;
    total: number;
    succeeded: number;
    failed: number;
    cacheHits: number;
    cacheMisses: number;
  }>;
  byService: Array<{
    service: string;
    total: number;
    failed: number;
    cacheHits: number;
    cacheMisses: number;
  }>;
  topPaths: Array<{
    service: string;
    path: string;
    count: number;
    cacheHits: number;
    avgMs: number;
  }>;
}

export interface GatewayLogItem {
  id: number;
  req_id: string;
  created_at: number;
  service: string;
  platform: string | null;
  mode: string;
  method: string;
  path: string;
  query_summary: string | null;
  status: number;
  outcome: string;
  cache_status: 'HIT' | 'MISS' | 'BYPASS';
  duration_ms: number;
  upstream_ms: number | null;
  client_ip: string | null;
  has_detail?: 0 | 1;
}

export interface GatewayLogPage {
  list: GatewayLogItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export function getEmbedConfig(signal?: AbortSignal): Promise<ApiResponse<EmbedConfigData>> {
  return request('/embed-config', (v) => v as EmbedConfigData, { signal });
}

export function getGatewayConfig(): Promise<ApiResponse<GatewayConfigData>> {
  return request('/system-config', (v) => v as GatewayConfigData);
}

export function updateGatewayConfig(input: GatewayConfigData): Promise<ApiResponse<GatewayConfigData>> {
  return request('/system-config', (v) => v as GatewayConfigData, { method: 'PUT', body: input });
}

export function getServicesStatus(refresh = false): Promise<ApiResponse<ServiceHealthStatus[]>> {
  return request(`/services/status${refresh ? '?refresh=1' : ''}`, (v) => v as ServiceHealthStatus[]);
}

export function resetServiceCircuit(serviceId: string): Promise<ApiResponse<ServiceGuardSnapshot | null>> {
  return request(`/services/${encodeURIComponent(serviceId)}/circuit/reset`, (v) => v as ServiceGuardSnapshot | null, {
    method: 'POST',
  });
}

export function getCacheStats(): Promise<ApiResponse<CacheStats>> {
  return request('/cache/stats', (v) => v as CacheStats);
}

export function purgeCache(filter?: { service?: string; pathPrefix?: string }): Promise<ApiResponse<{ removed: number; stats: CacheStats }>> {
  return request('/cache/purge', (v) => v as { removed: number; stats: CacheStats }, {
    method: 'POST',
    body: filter ?? {},
  });
}

export function getGatewayOverview(params: URLSearchParams): Promise<ApiResponse<GatewayOverview>> {
  return request(`/gateway/overview?${params.toString()}`, (v) => v as GatewayOverview);
}

export function getGatewayLogs(params: URLSearchParams): Promise<ApiResponse<GatewayLogPage>> {
  return request(`/gateway/logs?${params.toString()}`, (v) => v as GatewayLogPage);
}

export function getGatewayLogDetail(id: number, signal: AbortSignal): Promise<ApiResponse<Record<string, unknown>>> {
  return request(`/gateway/logs/${id}/detail`, (v) => v as Record<string, unknown>, { signal });
}

export function cleanupGatewayLogs(
  input: { mode: 'all' } | { mode: 'keepLatest'; count: number } | { mode: 'beforeTime'; time: number },
): Promise<ApiResponse<{ deleted: number }>> {
  return request('/gateway/logs', (v) => v as { deleted: number }, { method: 'DELETE', body: input });
}
