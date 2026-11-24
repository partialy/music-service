import { Link } from 'react-router-dom';
import { MusicLoginDialog } from './MusicLoginDialog';
import { validateCookie } from './validate-cookie';
import { CookiePairEditor } from './CookiePairEditor';
import { emptyCookiePair, validateCookiePairs, type CookiePair } from './cookie-pairs';
import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Form, Input, Tabs, Row, Select, Segmented, Space, Statistic, Table, Tag, App } from 'antd';
import { request } from '../../api/client';
import '../dashboard/dashboard.css';

type Summary = { total: number; succeeded: number; failed: number; p95Ms: number | null; errorRate: number;
  trend: { hour: number; total: number; failed: number }[] };
type Log = { id: string; created_at: number; module: string; mode: string; route: string; platform: string;
  status: number; outcome: string; duration_ms: number };
type Breakdown = Pick<Log, 'module' | 'platform' | 'route' | 'outcome'> & { total: number };
type CookieRow = { platform: string; adapter: string; enabled: number; updated_at: number };
const tabs = [{ key: 'summary', label: '运行概览' }, { key: 'requests', label: '请求明细' },
  { key: 'errors', label: '错误分析' }, { key: 'cookies', label: '平台 Cookie' }];
const date = (value: number) => new Date(value).toLocaleString('zh-CN', { hour12: false });
const common = [{ title: '模块', dataIndex: 'module' }, { title: '平台', dataIndex: 'platform' },
  { title: '路由', dataIndex: 'route' }, { title: '结果', dataIndex: 'outcome' }];
const platformOptions = [
  { label: '网易云', value: 'wy' }, { label: '酷狗', value: 'kg' }, { label: '酷我', value: 'kw' },
  { label: 'QQ 音乐', value: 'qq' }, { label: '咪咕', value: 'migu' }, { label: '千千', value: 'qianqian' },
  { label: '汽水', value: 'soda' }, { label: '5sing', value: 'fivesing' }, { label: 'Jamendo', value: 'jamendo' },
  { label: 'JOOX', value: 'joox' }, { label: 'Bilibili', value: 'bilibili' },
  { label: 'Apple Music', value: 'apple' }, { label: 'Spotify', value: 'spotify' },
];

const cookieTargets = [
  { label: 'KG · 酷狗 JS', value: 'kg' },
  { label: 'WY · 网易云 JS', value: 'wy' },
  { label: 'KG Lite · 酷狗概念版', value: 'kg-lite' },
  ...platformOptions.map(p => ({ label: 'lib-' + p.value + ' · Go ' + p.label, value: 'lib-' + p.value })),
];
function cookieTarget(target: string) {
  if (target.startsWith('lib-')) return { platform: target.slice(4), adapter: 'lib' };
  return { platform: target === 'kg-lite' ? 'kg' : target, adapter: target };
}
function cookieKey(row: CookieRow) {
  return row.adapter === 'lib' || !row.adapter ? 'lib-' + row.platform : row.adapter;
}

export function MusicOperationsPage() {
  const [tab, setTab] = useState('summary');
  const [platform, setPlatform] = useState<string>();
  const [source, setSource] = useState<string>();
  const [mode, setMode] = useState<string>();
  const [hours, setHours] = useState(24);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [summary, setSummary] = useState<Summary>();
  const [logs, setLogs] = useState<{ list: Log[]; total: number }>({ list: [], total: 0 });
  const [errors, setErrors] = useState<Breakdown[]>([]);
  const [cookies, setCookies] = useState<CookieRow[]>([]);
  const [error, setError] = useState('');
  const [loginOpen, setLoginOpen] = useState(false);
  const [wyAvailable, setWyAvailable] = useState(false);
  const [kgLiteAvailable, setKgLiteAvailable] = useState(false);
  const [kgAvailable, setKgAvailable] = useState(false);
  const [engineAvailable, setEngineAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const { message: toast } = App.useApp();
  const [form] = Form.useForm<{ target: string; cookieType: 'string' | 'pairs'; cookie: string; pairs: CookiePair[] }>();
  const cookieType = Form.useWatch('cookieType', form) ?? 'string';

  const [savingCookie, setSavingCookie] = useState(false);
  const refresh = () => setReload((n) => n + 1);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    request('/music/engine', (value) => value).then(response => { if (active) setEngineAvailable(Boolean((response.data as { available?: boolean })?.available)); }).catch(() => { if (active) setEngineAvailable(false); });
    request('/music/engine/wy', value => value).then(response => { if (active) setWyAvailable(Boolean((response.data as {available?: boolean})?.available)); }).catch(() => { if (active) setWyAvailable(false); });
    request('/music/engine/kg-lite', value => value).then(response => { if (active) setKgLiteAvailable(Boolean((response.data as {available?: boolean})?.available)); }).catch(() => { if (active) setKgLiteAvailable(false); });
    request('/music/engine/kg', value => value).then(response => { if (active) setKgAvailable(Boolean((response.data as {available?: boolean})?.available)); }).catch(() => { if (active) setKgAvailable(false); });
    const query = new URLSearchParams({ from: String(Date.now() - hours * 3600000), offset: String((page - 1) * 20) });
    if (platform) query.set('platform', platform);
    if (source) query.set('module', source);
    if (mode) query.set('mode', mode);
    const path = { summary: '/music/overview', requests: '/music/requests', errors: '/music/errors', cookies: '/credentials' }[tab];
    request(path + '?' + query, (value) => value).then((response) => {
      if (!response.success) throw new Error(response.msg);
      const value = response.data;
      if (!active) return;
      if (tab === 'summary') setSummary(value as Summary);
      if (tab === 'requests') setLogs(value as typeof logs);
      if (tab === 'errors') setErrors(value as Breakdown[]);
      if (tab === 'cookies') setCookies(value as CookieRow[]);
    }).catch((e: Error) => { if (active) setError(e.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [tab, platform, source, mode, hours, page, reload]);

  async function mutate(path: string, options: { method: 'PUT' | 'POST' | 'DELETE'; body?: unknown }) {
    try {
      const result = await request(path, (value) => value, { method: options.method, body: options.body });
      if (!result.success) throw new Error(result.msg);
      toast.success('操作成功');
      refresh();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
      return false;
    }
  }
  function suffix(adapter?: string) { return adapter ? '?adapter=' + encodeURIComponent(adapter) : ''; }
  const leaf = tabs.find((item) => item.key === tab)?.label;
  return <main className="dashboard-page">
    <header className="dashboard-header">
      <h1>{leaf}</h1>
      <Space><Tag color={engineAvailable ? "green" : "default"}>Go {engineAvailable ? "在线" : "离线"}</Tag><Tag color={kgAvailable ? "green" : "default"}>KG {kgAvailable ? "在线" : "离线"}</Tag><Tag color={kgLiteAvailable ? "green" : "default"}>KG Lite {kgLiteAvailable ? "在线" : "离线"}</Tag><Tag color={wyAvailable ? "green" : "default"}>WY {wyAvailable ? "在线" : "离线"}</Tag><Link to="/api-docs">接口文档</Link><Link to="/upstream-api-docs">原版接口文档</Link><Button onClick={refresh} loading={loading}>刷新</Button></Space>
    </header>
    <Tabs activeKey={tab} items={tabs} onChange={(key) => { setTab(key); setPage(1); }} />
      {error && <Alert showIcon type="error" message={error} />}
      {tab === 'cookies' && !engineAvailable && <Alert showIcon type="info" message="Go 音乐引擎当前不可用。" style={{ marginBottom: 16 }} />}
      {tab !== 'cookies' && <Space wrap style={{ marginBottom: 16 }}>
        <Select value={hours} onChange={(v) => { setHours(v); setPage(1); }} options={[{ value: 1, label: '最近 1 小时' }, { value: 24, label: '最近 24 小时' }, { value: 168, label: '最近 7 天' }]} />
        <Select allowClear value={source} placeholder="全部模块" onChange={(v) => { setSource(v); setPage(1); }} options={['lib', 'kg', 'kg-lite', 'wy'].map((value) => ({ value, label: value }))} />
        <Select allowClear value={platform} placeholder="全部平台" onChange={(v) => { setPlatform(v); setPage(1); }} options={platformOptions} />
        <Select allowClear value={mode} placeholder="全部来源" onChange={(v) => { setMode(v); setPage(1); }} options={[{ value: 'direct', label: '直连' }, { value: 'proxy', label: '代理' }]} />
      </Space>}
      {tab === 'summary' && summary && <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Row gutter={[16, 16]}>{[
          { title: '请求总量', value: summary.total }, { title: '成功请求', value: summary.succeeded },
          { title: '错误率', value: summary.errorRate * 100, suffix: '%', precision: 1 },
          { title: 'P95 耗时', value: summary.p95Ms ?? '—', suffix: summary.p95Ms == null ? undefined : 'ms' },
        ].map((stat) => <Col key={stat.title} xs={12} lg={6}><Card><Statistic {...stat} /></Card></Col>)}</Row>
        <Card title="每小时请求"><Table rowKey="hour" size="small" pagination={{ pageSize: 10 }} dataSource={summary.trend}
          columns={[{ title: '时间', dataIndex: 'hour', render: date }, { title: '请求', dataIndex: 'total' }, { title: '失败', dataIndex: 'failed' }]} /></Card>
      </Space>}
      {tab === 'requests' && <Table rowKey="id" loading={loading} dataSource={logs.list} scroll={{ x: 780 }}
        pagination={{ current: page, pageSize: 20, total: logs.total, showSizeChanger: false, onChange: setPage }}
        columns={[{ title: '时间', dataIndex: 'created_at', render: date }, ...common, { title: '来源', dataIndex: 'mode' },
          { title: 'HTTP', dataIndex: 'status' }, { title: '耗时 (ms)', dataIndex: 'duration_ms' }]} />}
      {tab === 'errors' && <Table rowKey={(r) => [r.module, r.platform, r.route, r.outcome].join(':')} loading={loading}
        dataSource={errors} pagination={false} columns={[...common, { title: '次数', dataIndex: 'total' }]} />}
      {tab === 'cookies' && <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Card title="配置 Cookie" extra={<Button disabled={!engineAvailable} onClick={() => setLoginOpen(true)}>扫码登录</Button>}>
          <Form form={form} layout="vertical" disabled={savingCookie} initialValues={{ cookieType: 'string', pairs: [emptyCookiePair()] }} onFinish={async ({ target, cookie, cookieType, pairs }) => {
            const checked = cookieType === 'pairs' ? validateCookiePairs(pairs, target) : validateCookie(cookie, target);
            if (!checked.ok) {
              form.setFields([{ name: cookieType === 'pairs' ? 'pairs' : 'cookie', errors: [checked.message] }]);
              return;
            }
            const { platform, adapter } = cookieTarget(target);
            setSavingCookie(true);
            try {
              if (await mutate('/credentials/' + platform + suffix(adapter), { method: 'PUT', body: { cookie: checked.value } })) {
                form.resetFields(['cookie', 'pairs']);
              }
            } finally { setSavingCookie(false); }
          }}>
            <Form.Item name="target" label="引擎 / 音源" rules={[{ required: true }]}>
              <Select showSearch optionFilterProp="label" placeholder="选择独立 Cookie 配置" options={cookieTargets} />
            </Form.Item>
            <Form.Item name="cookieType" label="Cookie 类型" extra="切换输入方式时保留各自未保存的内容。">
              <Segmented options={[{ label: '字符串', value: 'string' }, { label: '键值对', value: 'pairs' }]} />
            </Form.Item>
            {cookieType === 'pairs' ? <Form.Item key="pairs" name="pairs" label="Cookie 键值对" dependencies={['target']}
              extra="空键自动忽略，值可以为空；保存时自动拼接为 Cookie 字符串。"
              rules={[{ validator: (_, value) => {
                const checked = validateCookiePairs(value, form.getFieldValue('target'));
                return checked.ok ? Promise.resolve() : Promise.reject(new Error(checked.message));
              } }]}>
              <CookiePairEditor disabled={savingCookie} onInvalidPaste={() => form.setFields([
                { name: 'pairs', errors: ['Cookie 不能包含换行、Tab 或其他控制字符'] },
              ])} />
            </Form.Item> : <Form.Item key="string" name="cookie" label="Cookie" dependencies={['target']} validateTrigger={['onChange', 'onBlur']}
              extra="格式：key=value; key2=value2。仅填写请求 Cookie 的值，不包含请求头名称。Spotify 支持 JSON 配置。"
              rules={[{ validator: (_, value) => {
                const checked = validateCookie(value, form.getFieldValue('target'));
                return checked.ok ? Promise.resolve() : Promise.reject(new Error(checked.message));
              } }]}>
              <Input.Password autoComplete="off" placeholder="key=value; key2=value2"
                onPaste={event => {
                  // A single-line input silently removes pasted line breaks.
                  const pasted = event.clipboardData.getData('text');
                  if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(pasted)) {
                    event.preventDefault();
                    form.setFields([{ name: 'cookie', errors: ['Cookie 不能包含换行、Tab 或其他控制字符，请复制单行请求 Cookie'] }]);
                  }
                }} />
            </Form.Item>}
            <Button type="primary" htmlType="submit" loading={savingCookie}>保存 Cookie</Button>
          </Form>
        </Card>
        <Table rowKey={(row) => row.platform + ':' + row.adapter} dataSource={cookies} loading={loading} scroll={{ x: 520 }}
          columns={[{ title: '引擎 / 音源', render: (_, row: CookieRow) => <Tag>{cookieKey(row)}{!row.adapter ? '（旧配置）' : ''}</Tag> },
            { title: '状态', dataIndex: 'enabled', render: (enabled: number) => <Tag color={enabled ? 'green' : 'default'}>{enabled ? '启用' : '停用'}</Tag> },
            { title: '更新时间', dataIndex: 'updated_at', render: date },
            { title: '操作', render: (_, r: CookieRow) => <Space>
              <Button size="small" disabled={!r.enabled || (r.adapter === "kg" ? !kgAvailable : r.adapter === "kg-lite" ? !kgLiteAvailable : r.adapter === "wy" ? !wyAvailable : !engineAvailable)} onClick={() => void mutate('/credentials/' + r.platform + '/test' + suffix(r.adapter), { method: 'POST' })}>检测</Button>
              <Button size="small" disabled={!r.enabled} onClick={() => void mutate('/credentials/' + r.platform + suffix(r.adapter), { method: 'DELETE' })}>停用</Button>
            </Space> }]} />
      </Space>}
      {loginOpen && <MusicLoginDialog onClose={() => setLoginOpen(false)} onSaved={() => { toast.success('登录成功，凭据已保存'); refresh(); }} />}
  </main>;
}
