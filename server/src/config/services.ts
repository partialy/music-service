import type { AppConfig } from './env';

export type ServiceId = 'kg' | 'kg-lite' | 'wy' | 'qq' | 'lib';

export interface UpstreamServiceDef {
  id: ServiceId;
  label: string;
  protocol: 'http' | 'go-rpc';
  baseUrl: string;
  timeoutMs: number;
  maxConcurrency: number;
  healthPath: string;
  rawMountPrefix?: string;
  rawProxyPrefix?: string;
  v1MountPrefix: string;
  v1WrapEnvelope?: boolean;
  v1StreamDirect?: boolean;
  v1ProxyPrefix: string;
  defaultPlatform?: string;
  credentialAdapter?: string;
  version: string;
  upstream: string;
  testPath?: string;
  testQuery?: Record<string, string>;
}

/**
 * 声明式子服务注册表：新增或调整子服务仅需在此增删配置，
 * 路由转发、健康探测、并发熔断、缓存归类与管理状态均自动生效。
 */
export function buildServiceRegistry(config: AppConfig): UpstreamServiceDef[] {
  const maxConcurrency = config.gatewayMaxConcurrentPerService;
  return [
    {
      id: 'kg',
      label: '酷狗音乐 JS',
      protocol: 'http',
      baseUrl: config.musicKgUrl,
      timeoutMs: config.musicKgTimeoutMs,
      maxConcurrency,
      healthPath: '/',
      rawMountPrefix: '/kg',
      rawProxyPrefix: '/proxy/kg',
      v1MountPrefix: '/api/v1/kg',
      v1ProxyPrefix: '/api/v1/proxy/kg',
      v1WrapEnvelope: false,
      defaultPlatform: 'kg',
      credentialAdapter: 'kg',
      version: '1.6.3',
      upstream: '786fe07514b99158d19b24f7f5cea11977a1db67',
      testPath: '/search',
      testQuery: { keywords: 'music', type: 'song' },
    },
    {
      id: 'kg-lite',
      label: '酷狗概念版 JS',
      protocol: 'http',
      baseUrl: config.musicKgLiteUrl,
      timeoutMs: config.musicKgLiteTimeoutMs,
      maxConcurrency,
      healthPath: '/',
      rawMountPrefix: '/kg-lite',
      rawProxyPrefix: '/proxy/kg-lite',
      v1MountPrefix: '/api/v1/kg-lite',
      v1ProxyPrefix: '/api/v1/proxy/kg-lite',
      v1WrapEnvelope: false,
      defaultPlatform: 'kg',
      credentialAdapter: 'kg-lite',
      version: '1.6.3',
      upstream: '786fe07514b99158d19b24f7f5cea11977a1db67',
      testPath: '/search',
      testQuery: { keywords: 'music', type: 'song' },
    },
    {
      id: 'wy',
      label: '网易云音乐 JS',
      protocol: 'http',
      baseUrl: config.musicWyUrl,
      timeoutMs: config.musicWyTimeoutMs,
      maxConcurrency,
      healthPath: '/',
      rawMountPrefix: '/wy',
      rawProxyPrefix: '/proxy/wy',
      v1MountPrefix: '/api/v1/wy',
      v1ProxyPrefix: '/api/v1/proxy/wy',
      v1WrapEnvelope: false,
      defaultPlatform: 'wy',
      credentialAdapter: 'wy',
      version: '4.34.1',
      upstream: 'f653cc3ba2b5d63a098d7e7c3e077796848fad94',
      testPath: '/search',
      testQuery: { keywords: 'music', type: '1' },
    },
    {
      id: 'qq',
      label: 'QQ 音乐 Python',
      protocol: 'http',
      baseUrl: config.musicQqUrl,
      timeoutMs: config.musicQqTimeoutMs,
      maxConcurrency,
      healthPath: '/',
      rawMountPrefix: '/qq',
      rawProxyPrefix: '/proxy/qq',
      v1MountPrefix: '/api/v1/qq',
      v1ProxyPrefix: '/api/v1/proxy/qq',
      v1WrapEnvelope: false,
      v1StreamDirect: true,
      defaultPlatform: 'qq',
      credentialAdapter: 'qq',
      version: '0.9.0',
      upstream: 'QQMusicApi-0.9.0-local',
      testPath: '/login/check_expired',
    },
    {
      id: 'lib',
      label: 'Go 多平台引擎',
      protocol: 'go-rpc',
      baseUrl: config.musicGoUrl,
      timeoutMs: config.musicGoTimeoutMs,
      maxConcurrency,
      healthPath: '/healthz',
      v1MountPrefix: '/api/v1/lib',
      v1ProxyPrefix: '/api/v1/proxy/lib',
      credentialAdapter: 'lib',
      version: 'v1.1.3',
      upstream: '3c48a6bb23944ee12c2ae286a68cb8ce44e768c7',
    },
  ];
}
