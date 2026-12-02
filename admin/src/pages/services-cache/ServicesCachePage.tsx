import { useCallback, useEffect, useState } from 'react';
import { Alert, App, Button, Card, Col, Input, Popconfirm, Progress, Row, Select, Space, Statistic, Table, Tag, Typography } from 'antd';
import { RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import {
  getCacheStats,
  getServicesStatus,
  purgeCache,
  resetServiceCircuit,
  type CacheStats,
  type ServiceHealthStatus,
} from '../../api/systemConfig';
import '../dashboard/dashboard.css';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB'];
  let val = bytes;
  let idx = -1;
  do { val /= 1024; idx += 1; } while (val >= 1024 && idx < units.length - 1);
  return `${val.toFixed(val >= 10 ? 1 : 2)} ${units[idx]}`;
}

export function ServicesCachePage() {
  const { message } = App.useApp();
  const [services, setServices] = useState<ServiceHealthStatus[]>([]);
  const [cacheStats, setCacheStats] = useState<CacheStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [purgeService, setPurgeService] = useState<string>();
  const [purgePrefix, setPurgePrefix] = useState('');
  const [purging, setPurging] = useState(false);

  const load = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setError('');
    try {
      const [svcRes, cacheRes] = await Promise.all([getServicesStatus(forceRefresh), getCacheStats()]);
      if (!svcRes.success) throw new Error(svcRes.msg);
      if (!cacheRes.success) throw new Error(cacheRes.msg);
      setServices(svcRes.data);
      setCacheStats(cacheRes.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '加载子服务与缓存状态失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(false); }, [load]);

  const handlePurge = async (all = false) => {
    setPurging(true);
    try {
      const filter = all
        ? undefined
        : {
            ...(purgeService ? { service: purgeService } : {}),
            ...(purgePrefix.trim() ? { pathPrefix: purgePrefix.trim() } : {}),
          };
      const res = await purgeCache(filter);
      if (!res.success) throw new Error(res.msg);
      message.success(res.msg);
      setCacheStats(res.data.stats);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : '清理缓存失败');
    } finally {
      setPurging(false);
    }
  };

  const handleResetCircuit = async (serviceId: string) => {
    try {
      const res = await resetServiceCircuit(serviceId);
      if (!res.success) throw new Error(res.msg);
      message.success(`子服务 ${serviceId} 熔断器已重置`);
      await load(false);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : '重置失败');
    }
  };

  const memPercent = cacheStats && cacheStats.maxMemoryBytes > 0
    ? Math.min(100, Math.round((cacheStats.bytesUsed / cacheStats.maxMemoryBytes) * 1000) / 10)
    : 0;

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">UPSTREAM &amp; MEMORY CACHE</div>
          <h1>子服务与缓存</h1>
        </div>
        <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => void load(true)}>
          立即探测并刷新
        </Button>
      </header>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Card title="注册子服务状态与熔断保护" style={{ borderRadius: 16 }}>
          <Table
            rowKey="id"
            loading={loading}
            pagination={false}
            dataSource={services}
            scroll={{ x: 860 }}
            columns={[
              {
                title: '子服务',
                render: (_, r: ServiceHealthStatus) => (
                  <Space>
                    <Tag color="blue">{r.id}</Tag>
                    <span>{r.label}</span>
                  </Space>
                ),
              },
              {
                title: '健康状态',
                render: (_, r: ServiceHealthStatus) => (
                  <Tag color={r.available ? 'green' : 'red'}>
                    {r.available ? `在线 (${r.latencyMs ?? 0}ms)` : '离线'}
                  </Tag>
                ),
              },
              {
                title: '挂载前缀',
                render: (_, r: ServiceHealthStatus) => (
                  <Space wrap size={4}>
                    {r.mountPrefixes.map((p) => <Tag key={p}><code>{p}/*</code></Tag>)}
                    {r.proxyPrefixes.map((p) => <Tag key={p} color="purple"><code>{p}/*</code></Tag>)}
                  </Space>
                ),
              },
              {
                title: '并发 / 上限',
                render: (_, r: ServiceHealthStatus) =>
                  r.guard ? `${r.guard.inFlight} / ${r.guard.maxConcurrency}` : '—',
              },
              {
                title: '熔断状态',
                render: (_, r: ServiceHealthStatus) => {
                  const state = r.guard?.state ?? 'closed';
                  const color = state === 'closed' ? 'green' : state === 'half_open' ? 'orange' : 'red';
                  const label = state === 'closed' ? '正常' : state === 'half_open' ? '半开探活' : '熔断中';
                  return (
                    <Space>
                      <Tag color={color}>{label}</Tag>
                      {(r.guard?.consecutiveFailures ?? 0) > 0 && (
                        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                          连败 {r.guard?.consecutiveFailures}
                        </Typography.Text>
                      )}
                    </Space>
                  );
                },
              },
              {
                title: '操作',
                render: (_, r: ServiceHealthStatus) => (
                  <Button
                    size="small"
                    icon={<RotateCcw size={13} />}
                    disabled={!r.guard || (r.guard.state === 'closed' && r.guard.consecutiveFailures === 0)}
                    onClick={() => void handleResetCircuit(r.id)}
                  >
                    重置熔断
                  </Button>
                ),
              },
            ]}
          />
        </Card>

        <Card
          title="纯内存分层 LRU 缓存"
          style={{ borderRadius: 16 }}
          extra={
            <Popconfirm title="清空全部内存缓存？" okText="确认清空" cancelText="取消" onConfirm={() => void handlePurge(true)}>
              <Button danger icon={<Trash2 size={14} />} loading={purging}>
                清空全部缓存
              </Button>
            </Popconfirm>
          }
        >
          {cacheStats && (
            <Space direction="vertical" size={18} style={{ width: '100%' }}>
              <Row gutter={[16, 16]}>
                <Col xs={12} md={6}>
                  <Statistic title="缓存条目 / 上限" value={`${cacheStats.entries} / ${cacheStats.maxEntries}`} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="内存占用" value={formatBytes(cacheStats.bytesUsed)} suffix={`/ ${formatBytes(cacheStats.maxMemoryBytes)}`} />
                  <Progress percent={memPercent} size="small" showInfo={false} style={{ marginTop: 6 }} />
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="命中率" value={cacheStats.hitRate} precision={1} suffix="%" valueStyle={{ color: '#2563eb' }} />
                  <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                    命中 {cacheStats.hits} / 未命中 {cacheStats.misses}
                  </Typography.Text>
                </Col>
                <Col xs={12} md={6}>
                  <Statistic title="LRU 淘汰次数" value={cacheStats.evictions} />
                </Col>
              </Row>

              <Space wrap>
                <Select
                  allowClear
                  placeholder="按子服务筛选清理"
                  value={purgeService}
                  onChange={setPurgeService}
                  style={{ width: 170 }}
                  options={services.map((s) => ({ value: s.id, label: `${s.id} (${s.label})` }))}
                />
                <Input
                  placeholder="按路径前缀清理，如 /search"
                  value={purgePrefix}
                  onChange={(e) => setPurgePrefix(e.target.value)}
                  style={{ width: 240 }}
                  allowClear
                />
                <Button
                  icon={<Trash2 size={14} />}
                  loading={purging}
                  disabled={!purgeService && !purgePrefix.trim()}
                  onClick={() => void handlePurge(false)}
                >
                  按条件清理
                </Button>
              </Space>

              <Table
                rowKey="service"
                size="small"
                pagination={false}
                dataSource={Object.entries(cacheStats.byService).map(([svc, stat]) => ({ service: svc, ...stat }))}
                columns={[
                  { title: '子服务', dataIndex: 'service', render: (v: string) => <Tag>{v}</Tag> },
                  { title: '缓存条目', dataIndex: 'entries' },
                  { title: '占用内存', dataIndex: 'bytesUsed', render: formatBytes },
                ]}
              />
            </Space>
          )}
        </Card>
      </Space>
    </main>
  );
}
