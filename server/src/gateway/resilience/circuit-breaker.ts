import { ApiError } from '../../api/types';
import type { ServiceId } from '../../config/services';

export type CircuitState = 'closed' | 'open' | 'half_open';

export interface ServiceGuardSnapshot {
  service: ServiceId;
  state: CircuitState;
  inFlight: number;
  maxConcurrency: number;
  consecutiveFailures: number;
  openUntil: number | null;
  totalRejected: number;
}

interface BreakerConfig {
  maxConcurrency: number;
  failureThreshold?: number;
  openDurationMs?: number;
}

class ServiceBreaker {
  private state: CircuitState = 'closed';
  private inFlight = 0;
  private consecutiveFailures = 0;
  private openUntil = 0;
  private halfOpenProbing = false;
  private totalRejected = 0;
  private readonly failureThreshold: number;
  private readonly openDurationMs: number;
  readonly maxConcurrency: number;

  constructor(readonly service: ServiceId, config: BreakerConfig, private readonly now = Date.now) {
    this.maxConcurrency = config.maxConcurrency;
    this.failureThreshold = config.failureThreshold ?? 10;
    this.openDurationMs = config.openDurationMs ?? 15_000;
  }

  acquire(): () => void {
    const current = this.now();
    if (this.state === 'open') {
      if (current < this.openUntil) {
        this.totalRejected++;
        throw new ApiError(503, 'server', `子服务 ${this.service} 熔断保护中，请稍后重试`);
      }
      this.state = 'half_open';
      this.halfOpenProbing = false;
    }
    if (this.state === 'half_open') {
      if (this.halfOpenProbing) {
        this.totalRejected++;
        throw new ApiError(503, 'server', `子服务 ${this.service} 正在探活恢复中`);
      }
      this.halfOpenProbing = true;
    }
    if (this.inFlight >= this.maxConcurrency) {
      if (this.state === 'half_open') this.halfOpenProbing = false;
      this.totalRejected++;
      throw new ApiError(503, 'server', `子服务 ${this.service} 并发繁忙，请稍后重试`);
    }
    this.inFlight++;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.inFlight = Math.max(0, this.inFlight - 1);
      if (this.state === 'half_open') this.halfOpenProbing = false;
    };
  }

  recordSuccess(): void {
    this.consecutiveFailures = 0;
    this.state = 'closed';
    this.openUntil = 0;
    this.halfOpenProbing = false;
  }

  recordFailure(): void {
    this.consecutiveFailures++;
    if (this.state === 'half_open' || this.consecutiveFailures >= this.failureThreshold) {
      this.state = 'open';
      this.openUntil = this.now() + this.openDurationMs;
      this.halfOpenProbing = false;
    }
  }

  reset(): void {
    this.state = 'closed';
    this.consecutiveFailures = 0;
    this.openUntil = 0;
    this.halfOpenProbing = false;
  }

  snapshot(): ServiceGuardSnapshot {
    const current = this.now();
    const effectiveState: CircuitState =
      this.state === 'open' && current >= this.openUntil ? 'half_open' : this.state;
    return {
      service: this.service,
      state: effectiveState,
      inFlight: this.inFlight,
      maxConcurrency: this.maxConcurrency,
      consecutiveFailures: this.consecutiveFailures,
      openUntil: effectiveState === 'open' ? this.openUntil : null,
      totalRejected: this.totalRejected,
    };
  }
}

export class ServiceGuardRegistry {
  private readonly guards = new Map<ServiceId, ServiceBreaker>();

  register(service: ServiceId, config: BreakerConfig, now = Date.now): void {
    this.guards.set(service, new ServiceBreaker(service, config, now));
  }

  acquire(service: ServiceId): () => void {
    const guard = this.guards.get(service);
    if (!guard) return () => {};
    return guard.acquire();
  }

  recordSuccess(service: ServiceId): void {
    this.guards.get(service)?.recordSuccess();
  }

  recordFailure(service: ServiceId): void {
    this.guards.get(service)?.recordFailure();
  }

  reset(service: ServiceId): void {
    this.guards.get(service)?.reset();
  }

  snapshot(service: ServiceId): ServiceGuardSnapshot | undefined {
    return this.guards.get(service)?.snapshot();
  }

  snapshots(): ServiceGuardSnapshot[] {
    return [...this.guards.values()].map((g) => g.snapshot());
  }
}
