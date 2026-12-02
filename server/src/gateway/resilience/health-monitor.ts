import type { ServiceId, UpstreamServiceDef } from '../../config/services';
import type { ServiceGuardRegistry, ServiceGuardSnapshot } from './circuit-breaker';

export interface ServiceHealthStatus {
  id: ServiceId;
  label: string;
  protocol: 'http' | 'go-rpc';
  available: boolean;
  latencyMs: number | null;
  checkedAt: number | null;
  version: string;
  upstream: string;
  mountPrefixes: string[];
  proxyPrefixes: string[];
  details?: Record<string, unknown>;
  guard?: ServiceGuardSnapshot;
}

/**
 * 后台周期健康探测，避免管理端频繁刷新放大子服务健康检查开销。
 */
export class ServiceHealthMonitor {
  private readonly states = new Map<ServiceId, { available: boolean; latencyMs: number | null; checkedAt: number | null; details?: Record<string, unknown> }>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly services: readonly UpstreamServiceDef[],
    private readonly guards: ServiceGuardRegistry,
    private readonly intervalMs = 15_000,
  ) {
    for (const svc of services) {
      this.states.set(svc.id, { available: false, latencyMs: null, checkedAt: null });
    }
  }

  start(): void {
    if (this.timer) return;
    void this.probeAll();
    this.timer = setInterval(() => { void this.probeAll(); }, this.intervalMs).unref();
  }

  stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  async probeOne(service: UpstreamServiceDef): Promise<ServiceHealthStatus> {
    const start = performance.now();
    let available = false;
    let details: Record<string, unknown> | undefined;
    try {
      const response = await fetch(service.baseUrl + service.healthPath, {
        signal: AbortSignal.timeout(2500),
        redirect: 'error',
      });
      available = response.ok;
      if (available && service.protocol === 'go-rpc') {
        const json = await response.json().catch(() => null);
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          details = json as Record<string, unknown>;
        }
      } else {
        await response.body?.cancel();
      }
    } catch {
      available = false;
    }
    const latencyMs = Math.round(performance.now() - start);
    const checkedAt = Date.now();
    this.states.set(service.id, { available, latencyMs: available ? latencyMs : null, checkedAt, details });
    return this.formatStatus(service);
  }

  async probeAll(): Promise<ServiceHealthStatus[]> {
    return Promise.all(this.services.map((svc) => this.probeOne(svc)));
  }

  async getStatus(id: ServiceId, forceRefresh = false): Promise<ServiceHealthStatus | undefined> {
    const svc = this.services.find((item) => item.id === id);
    if (!svc) return undefined;
    const state = this.states.get(id);
    if (forceRefresh || !state?.checkedAt || Date.now() - state.checkedAt > this.intervalMs) {
      return this.probeOne(svc);
    }
    return this.formatStatus(svc);
  }

  async listStatuses(forceRefresh = false): Promise<ServiceHealthStatus[]> {
    if (forceRefresh) return this.probeAll();
    const now = Date.now();
    const stale = this.services.filter((svc) => {
      const state = this.states.get(svc.id);
      return !state?.checkedAt || now - state.checkedAt > this.intervalMs;
    });
    if (stale.length) {
      await Promise.all(stale.map((svc) => this.probeOne(svc)));
    }
    return this.services.map((svc) => this.formatStatus(svc));
  }

  private formatStatus(svc: UpstreamServiceDef): ServiceHealthStatus {
    const state = this.states.get(svc.id) ?? { available: false, latencyMs: null, checkedAt: null };
    const mountPrefixes = [svc.rawMountPrefix, svc.v1MountPrefix].filter((v): v is string => Boolean(v));
    const proxyPrefixes = [svc.rawProxyPrefix, svc.v1ProxyPrefix].filter((v): v is string => Boolean(v));
    return {
      id: svc.id,
      label: svc.label,
      protocol: svc.protocol,
      available: state.available,
      latencyMs: state.latencyMs,
      checkedAt: state.checkedAt,
      version: svc.version,
      upstream: svc.upstream,
      mountPrefixes,
      proxyPrefixes,
      details: state.details,
      guard: this.guards.snapshot(svc.id),
    };
  }
}
