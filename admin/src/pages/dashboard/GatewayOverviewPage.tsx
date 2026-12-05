import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Progress, Row, Select, Space, Statistic, Table, Tag } from 'antd';
import { RefreshCw } from 'lucide-react';
import {
  getGatewayOverview,
  getServicesStatus,
  type GatewayOverview,
  type ServiceHealthStatus,
} from '../../api/systemConfig';
import './dashboard.css';

const HOUR_OPTIONS = [
  { value: 1, label: '最近 1 小时' },
  { value: 24, label: '最近 24 小时' },
  { value: 168, label: '最近 7 天' },
];

const SERVICE_OPTIONS = [
  { value: 'kg', label: 'kg (酷狗 JS)' },
  { value: 'kg-lite', label: 'kg-lite (酷狗概念版)' },
  { value: 'wy', label: 'wy (网易云 JS)' },
  { value: 'qq', label: 'qq (QQ 音乐 Python)' },
  { value: 'lib', label: 'lib (Go 引擎)' },
];

const formatHour = (ms: number) =>
  new Date(ms).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });

export function GatewayOverviewPage() {
  const [hours, setHours] = useState(24);
  const [service, setService] = useState<string>();
  const [mode, setMode] = useState<string>();
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [overview, setOverview] = useState<GatewayOverview | null>(null);
  const [services, setServices] = useState<ServiceHealthStatus[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ from: String(Date.now() - hours * 3_600_000) });
    if (service) params.set('service', service);
    if (mode) params.set('mode', mode);

    void Promise.all([getGatewayOverview(params), getServicesStatus()])
      .then(([ovRes, svcRes]) => {
        if (!active) return;
        if (!ovRes.success) throw new Error(ovRes.msg);
        setOverview(ovRes.data);
        if (svcRes.success) setServices(svcRes.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : '加载概览失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [hours, service, mode, reload]);

  const buckets = overview?.latencyBuckets;
  const totalBucket = buckets
    ? buckets.lt100 + buckets.lt300 + buckets.lt1000 + buckets.lt3000 + buckets.gte3000
    : 0;

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">GATEWAY TELEMETRY</div>
          <h1>运行概览</h1>
        </div>
        <Space wrap>
          {services.map((svc) => (
            <Tag key={svc.id} color={svc.available ? 'green' : 'default'}>
              {svc.id.toUpperCase()} {svc.available ? `在线${svc.latencyMs != null ? ` ${svc.latencyMs}ms` : ''}` : '离线'}
            </Tag>
          ))}
          <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => setReload((n) => n + 1)}>
            刷新
          </Button>
        </Space>
      </header>

      <Space wrap style={{ marginBottom: 16 }}>
        <Select value={hours} onChange={setHours} options={HOUR_OPTIONS} style={{ width: 140 }} />
        <Select allowClear placeholder="全部子服务" value={service} onChange={setService} options={SERVICE_OPTIONS} style={{ width: 170 }} />
        <Select
          allowClear
          placeholder="全部模式"
          value={mode}
          onChange={setMode}
          options={[{ value: 'direct', label: '直连 (direct)' }, { value: 'proxy', label: '托管代理 (proxy)' }]}
          style={{ width: 150 }}
        />
      </Space>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

      {overview && (
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Row gutter={[16, 16]}>
            <Col xs={12} lg={6}>
              <Card style={{ borderRadius: 16 }}>
                <Statistic title="请求总量" value={overview.total} />
              </Card>
            </Col>
            <Col xs={12} lg={6}>
              <Card style={{ borderRadius: 16 }}>
                <Statistic
                  title="成功率"
                  value={overview.successRate ?? 100}
                  precision={1}
                  suffix="%"
                  valueStyle={{ color: (overview.successRate ?? 100) >= 95 ? '#16a34a' : '#dc2626' }}
                />
              </Card>
            </Col>
            <Col xs={12} lg={6}>
              <Card style={{ borderRadius: 16 }}>
                <Statistic
                  title="缓存命中率"
                  value={overview.cacheHitRate}
                  precision={1}
                  suffix="%"
                  valueStyle={{ color: '#2563eb' }}
                />
              </Card>
            </Col>
            <Col xs={12} lg={6}>
              <Card style={{ borderRadius: 16 }}>
                <Statistic
                  title="平均 / P95 耗时"
                  value={overview.avgMs === null ? '—' : `${overview.avgMs} / ${overview.p95Ms ?? '—'}`}
                  suffix={overview.avgMs === null ? undefined : 'ms'}
                />
              </Card>
            </Col>
          </Row>

          <Row gutter={[16, 16]}>
            <Col xs={24} lg={14}>
              <Card title="按小时流量与缓存趋势" style={{ borderRadius: 16 }}>
                <Table
                  rowKey="hour"
                  size="small"
                  pagination={{ pageSize: 8 }}
                  dataSource={overview.trend}
                  columns={[
                    { title: '时段', dataIndex: 'hour', render: formatHour },
                    { title: '总量', dataIndex: 'total' },
                    { title: '成功', dataIndex: 'succeeded' },
                    { title: '失败', dataIndex: 'failed' },
                    { title: '缓存命中', dataIndex: 'cacheHits' },
                    { title: '回源(MISS)', dataIndex: 'cacheMisses' },
                  ]}
                />
              </Card>
            </Col>
            <Col xs={24} lg={10}>
              <Card title="耗时分布与子服务占比" style={{ borderRadius: 16 }}>
                {buckets && (
                  <Space direction="vertical" size={10} style={{ width: '100%', marginBottom: 20 }}>
                    {[
                      { label: '< 100ms', count: buckets.lt100, color: '#16a34a' },
                      { label: '100 - 300ms', count: buckets.lt300, color: '#2563eb' },
                      { label: '300ms - 1s', count: buckets.lt1000, color: '#0d9488' },
                      { label: '1s - 3s', count: buckets.lt3000, color: '#d97706' },
                      { label: '>= 3s', count: buckets.gte3000, color: '#dc2626' },
                    ].map((b) => (
                      <div key={b.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ width: 92, fontSize: 12, color: '#64748b' }}>{b.label}</span>
                        <Progress
                          percent={totalBucket ? Math.round((b.count / totalBucket) * 100) : 0}
                          strokeColor={b.color}
                          size="small"
                          style={{ flex: 1, marginBottom: 0 }}
                        />
                        <span style={{ width: 42, textAlign: 'right', fontSize: 12 }}>{b.count}</span>
                      </div>
                    ))}
                  </Space>
                )}
                <Table
                  rowKey="service"
                  size="small"
                  pagination={false}
                  dataSource={overview.byService}
                  columns={[
                    { title: '子服务', dataIndex: 'service', render: (v: string) => <Tag>{v}</Tag> },
                    { title: '总量', dataIndex: 'total' },
                    { title: '失败', dataIndex: 'failed' },
                    { title: '命中', dataIndex: 'cacheHits' },
                  ]}
                />
              </Card>
            </Col>
          </Row>

          <Card title="热门接口 Top 10" style={{ borderRadius: 16 }}>
            <Table
              rowKey={(r) => `${r.service}:${r.path}`}
              size="small"
              pagination={false}
              dataSource={overview.topPaths}
              columns={[
                { title: '子服务', dataIndex: 'service', render: (v: string) => <Tag>{v}</Tag> },
                { title: '路径', dataIndex: 'path', render: (v: string) => <code>{v}</code> },
                { title: '请求数', dataIndex: 'count' },
                { title: '缓存命中', dataIndex: 'cacheHits' },
                { title: '平均耗时 (ms)', dataIndex: 'avgMs' },
              ]}
            />
          </Card>
        </Space>
      )}
    </main>
  );
}
