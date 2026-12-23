import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Input, Popconfirm, Select, Space, Table, Tag, Typography } from 'antd';
import { RefreshCw, Trash2 } from 'lucide-react';
import { cleanupGatewayLogs, getGatewayLogs, type GatewayLogItem } from '../../api/systemConfig';
import { GatewayErrorDetailDialog } from './GatewayErrorDetailDialog';
import '../dashboard/dashboard.css';

const formatTime = (ms: number) => new Date(ms).toLocaleString('zh-CN', { hour12: false });

const CACHE_COLORS: Record<string, string> = {
  HIT: 'blue',
  MISS: 'gold',
  BYPASS: 'default',
};

const OUTCOME_COLORS: Record<string, string> = {
  success: 'green',
  input: 'orange',
  cancelled: 'default',
  upstream: 'red',
  timeout: 'volcano',
  credentials: 'magenta',
  server: 'red',
};

export function GatewayLogsPage() {
  const { message } = App.useApp();
  const [hours, setHours] = useState(24);
  const [service, setService] = useState<string>();
  const [mode, setMode] = useState<string>();
  const [cacheStatus, setCacheStatus] = useState<string>();
  const [outcome, setOutcome] = useState<string>();
  const [pathQuery, setPathQuery] = useState('');
  const [reqIdQuery, setReqIdQuery] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [detailRow, setDetailRow] = useState<GatewayLogItem>();
  const [data, setData] = useState<{ list: GatewayLogItem[]; total: number }>({ list: [], total: 0 });

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    const params = new URLSearchParams({
      from: String(Date.now() - hours * 3_600_000),
      limit: '20',
      offset: String((page - 1) * 20),
    });
    if (service) params.set('service', service);
    if (mode) params.set('mode', mode);
    if (cacheStatus) params.set('cacheStatus', cacheStatus);
    if (outcome) params.set('outcome', outcome);
    if (pathQuery.trim()) params.set('path', pathQuery.trim());
    if (reqIdQuery.trim()) params.set('reqId', reqIdQuery.trim());

    void getGatewayLogs(params)
      .then((res) => {
        if (!active) return;
        if (!res.success) throw new Error(res.msg);
        setData({ list: res.data.list, total: res.data.total });
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : '加载请求日志失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [hours, service, mode, cacheStatus, outcome, pathQuery, reqIdQuery, page, reload]);

  const handleCleanup = async (payload: { mode: 'all' } | { mode: 'keepLatest'; count: number }) => {
    try {
      const res = await cleanupGatewayLogs(payload);
      if (!res.success) throw new Error(res.msg);
      message.success(`已清理 ${res.data.deleted} 条日志`);
      setPage(1);
      setReload((n) => n + 1);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : '清理失败');
    }
  };

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">UNIFIED ACCESS LOGS</div>
          <h1>请求日志</h1>
        </div>
        <Space wrap>
          <Popconfirm
            title="保留最新 1000 条日志并清理更早记录？"
            okText="确认清理"
            cancelText="取消"
            onConfirm={() => void handleCleanup({ mode: 'keepLatest', count: 1000 })}
          >
            <Button icon={<Trash2 size={14} />}>保留最新 1000 条</Button>
          </Popconfirm>
          <Popconfirm
            title="清空全部请求日志？"
            okText="全部清空"
            cancelText="取消"
            onConfirm={() => void handleCleanup({ mode: 'all' })}
          >
            <Button danger icon={<Trash2 size={14} />}>清空日志</Button>
          </Popconfirm>
          <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => setReload((n) => n + 1)}>
            刷新
          </Button>
        </Space>
      </header>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

      <Card style={{ borderRadius: 16 }}>
        <Space wrap style={{ marginBottom: 16 }}>
          <Select
            value={hours}
            onChange={(v) => { setHours(v); setPage(1); }}
            style={{ width: 130 }}
            options={[
              { value: 1, label: '最近 1 小时' },
              { value: 24, label: '最近 24 小时' },
              { value: 168, label: '最近 7 天' },
            ]}
          />
          <Select
            allowClear
            placeholder="子服务"
            value={service}
            onChange={(v) => { setService(v); setPage(1); }}
            style={{ width: 120 }}
            options={['kg', 'kg-lite', 'wy', 'qq', 'lib'].map((v) => ({ value: v, label: v }))}
          />
          <Select
            allowClear
            placeholder="模式"
            value={mode}
            onChange={(v) => { setMode(v); setPage(1); }}
            style={{ width: 110 }}
            options={[{ value: 'direct', label: '直连' }, { value: 'proxy', label: '代理' }]}
          />
          <Select
            allowClear
            placeholder="缓存状态"
            value={cacheStatus}
            onChange={(v) => { setCacheStatus(v); setPage(1); }}
            style={{ width: 120 }}
            options={['HIT', 'MISS', 'BYPASS'].map((v) => ({ value: v, label: v }))}
          />
          <Select
            allowClear
            placeholder="结果分类"
            value={outcome}
            onChange={(v) => { setOutcome(v); setPage(1); }}
            style={{ width: 120 }}
            options={['success', 'input', 'upstream', 'timeout', 'credentials', 'server', 'cancelled'].map((v) => ({ value: v, label: v }))}
          />
          <Input.Search
            allowClear
            placeholder="按路径模糊搜索"
            style={{ width: 220 }}
            onSearch={(val) => { setPathQuery(val); setPage(1); }}
          />
          <Input.Search
            allowClear
            placeholder="按 Req ID 搜索"
            style={{ width: 200 }}
            onSearch={(val) => { setReqIdQuery(val); setPage(1); }}
          />
        </Space>

        <Table
          rowKey="id"
          size="small"
          loading={loading}
          dataSource={data.list}
          scroll={{ x: 1320 }}
          pagination={{
            current: page,
            pageSize: 20,
            total: data.total,
            showSizeChanger: false,
            showTotal: (t) => `共 ${t} 条`,
            onChange: setPage,
          }}
          columns={[
            { title: '时间', dataIndex: 'created_at', width: 165, render: formatTime },
            { title: '子服务', dataIndex: 'service', width: 88, render: (v: string) => <Tag>{v}</Tag> },
            { title: '平台', dataIndex: 'platform', width: 80, render: (v: string | null) => v || '—' },
            { title: '模式', dataIndex: 'mode', width: 72 },
            { title: '方法', dataIndex: 'method', width: 68 },
            {
              title: '路径 / 参数摘要',
              render: (_, r: GatewayLogItem) => (
                <div style={{ minWidth: 240, overflowWrap: 'anywhere' }}>
                  <code>{r.path}</code>
                  {r.query_summary && (
                    <div>
                      <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                        ?{r.query_summary}
                      </Typography.Text>
                    </div>
                  )}
                </div>
              ),
            },
            {
              title: '缓存',
              dataIndex: 'cache_status',
              width: 82,
              render: (v: string) => <Tag color={CACHE_COLORS[v] ?? 'default'}>{v}</Tag>,
            },
            { title: 'HTTP', dataIndex: 'status', width: 68 },
            {
              title: '结果',
              dataIndex: 'outcome',
              width: 96,
              render: (v: string) => <Tag color={OUTCOME_COLORS[v] ?? 'default'}>{v}</Tag>,
            },
            {
              title: '总/上游 (ms)',
              width: 112,
              render: (_, r: GatewayLogItem) => `${r.duration_ms} / ${r.upstream_ms ?? '—'}`,
            },
            {
              title: 'Req ID',
              dataIndex: 'req_id',
              width: 128,
              render: (v: string) => (
                <Typography.Text code copyable={{ text: v }} style={{ whiteSpace: 'nowrap' }}>
                  {v.slice(0, 8)}
                </Typography.Text>
              ),
            },
            {
              title: '详情',
              width: 96,
              align: 'center',
              fixed: 'right',
              render: (_, row: GatewayLogItem) => row.has_detail
                ? <Button size="small" onClick={() => setDetailRow(row)}>查看详情</Button>
                : '—',
            },
          ]}
        />
        <GatewayErrorDetailDialog row={detailRow} onClose={() => setDetailRow(undefined)} />
      </Card>
    </main>
  );
}
