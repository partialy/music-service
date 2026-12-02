/**
 * 并发请求折叠（Singleflight）：同一瞬间相同缓存键的并发回源只执行 1 次，
 * 其余并发等待并共享结果；发生错误时立即释放键，不污染后续重试。
 */
export class Singleflight {
  private readonly inFlight = new Map<string, Promise<unknown>>();

  async run<T>(key: string, fn: () => Promise<T>): Promise<{ value: T; shared: boolean }> {
    const existing = this.inFlight.get(key) as Promise<T> | undefined;
    if (existing) {
      return { value: await existing, shared: true };
    }
    const promise = fn();
    this.inFlight.set(key, promise);
    try {
      const value = await promise;
      return { value, shared: false };
    } finally {
      if (this.inFlight.get(key) === promise) {
        this.inFlight.delete(key);
      }
    }
  }

  size(): number {
    return this.inFlight.size;
  }
}
