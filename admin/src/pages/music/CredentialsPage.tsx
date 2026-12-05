import { useEffect, useState } from 'react';
import { Alert, App, Button, Card, Form, Input, Segmented, Select, Space, Table, Tag } from 'antd';
import { RefreshCw } from 'lucide-react';
import { request } from '../../api/client';
import { getServicesStatus, type ServiceHealthStatus } from '../../api/systemConfig';
import '../dashboard/dashboard.css';
import { CookiePairEditor } from './CookiePairEditor';
import { emptyCookiePair, validateCookiePairs, type CookiePair } from './cookie-pairs';
import { MusicLoginDialog } from './MusicLoginDialog';
import { validateCookie } from './validate-cookie';

type CookieRow = { platform: string; adapter: string; enabled: number; updated_at: number };

const formatDate = (value: number) => new Date(value).toLocaleString('zh-CN', { hour12: false });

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
  { label: 'QQ · QQ 音乐 Python', value: 'qq' },
  ...platformOptions.map((p) => ({ label: `lib-${p.value} · Go ${p.label}`, value: `lib-${p.value}` })),
];

function cookieTarget(target: string) {
  if (target.startsWith('lib-')) return { platform: target.slice(4), adapter: 'lib' };
  return { platform: target === 'kg-lite' ? 'kg' : target, adapter: target };
}

function cookieKey(row: CookieRow) {
  return row.adapter === 'lib' || !row.adapter ? `lib-${row.platform}` : row.adapter;
}

export function CredentialsPage() {
  const { message: toast } = App.useApp();
  const [cookies, setCookies] = useState<CookieRow[]>([]);
  const [services, setServices] = useState<ServiceHealthStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [loginOpen, setLoginOpen] = useState(false);
  const [savingCookie, setSavingCookie] = useState(false);
  const [form] = Form.useForm<{ target: string; cookieType: 'string' | 'pairs'; cookie: string; pairs: CookiePair[] }>();
  const cookieType = Form.useWatch('cookieType', form) ?? 'string';

  const refresh = () => setReload((n) => n + 1);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    void Promise.all([
      request('/credentials', (v) => v as CookieRow[]),
      getServicesStatus(),
    ])
      .then(([credRes, svcRes]) => {
        if (!active) return;
        if (!credRes.success) throw new Error(credRes.msg);
        setCookies(credRes.data);
        if (svcRes.success) setServices(svcRes.data);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : '加载凭据失败');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [reload]);

  const isAvailable = (id: string) => Boolean(services.find((s) => s.id === id)?.available);
  const engineAvailable = isAvailable('lib');

  async function mutate(path: string, options: { method: 'PUT' | 'POST' | 'DELETE'; body?: unknown }) {
    try {
      const result = await request(path, (value) => value, options);
      if (!result.success) throw new Error(result.msg);
      toast.success('操作成功');
      refresh();
      return true;
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '操作失败');
      return false;
    }
  }

  function suffix(adapter?: string) {
    return adapter ? `?adapter=${encodeURIComponent(adapter)}` : '';
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">MANAGED CREDENTIALS</div>
          <h1>凭据管理</h1>
        </div>
        <Space wrap>
          {services.map((s) => (
            <Tag key={s.id} color={s.available ? 'green' : 'default'}>
              {s.id.toUpperCase()} {s.available ? '在线' : '离线'}
            </Tag>
          ))}
          <Button icon={<RefreshCw size={15} />} loading={loading} onClick={refresh}>
            刷新
          </Button>
        </Space>
      </header>

      {error && <Alert showIcon type="error" message={error} style={{ marginBottom: 16 }} />}
      {!engineAvailable && <Alert showIcon type="info" message="Go 音乐引擎当前不可用，扫码登录与 lib 凭据检测暂不可用。" style={{ marginBottom: 16 }} />}

      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Card
          title="配置托管 Cookie（AES-256-GCM 加密存储）"
          style={{ borderRadius: 16 }}
          extra={<Button disabled={!engineAvailable} onClick={() => setLoginOpen(true)}>扫码登录</Button>}
        >
          <Form
            form={form}
            layout="vertical"
            disabled={savingCookie}
            initialValues={{ cookieType: 'string', pairs: [emptyCookiePair()] }}
            onFinish={async ({ target, cookie, cookieType: type, pairs }) => {
              const checked = type === 'pairs' ? validateCookiePairs(pairs, target) : validateCookie(cookie, target);
              if (!checked.ok) {
                form.setFields([{ name: type === 'pairs' ? 'pairs' : 'cookie', errors: [checked.message] }]);
                return;
              }
              const { platform, adapter } = cookieTarget(target);
              setSavingCookie(true);
              try {
                if (await mutate(`/credentials/${platform}${suffix(adapter)}`, { method: 'PUT', body: { cookie: checked.value } })) {
                  form.resetFields(['cookie', 'pairs']);
                }
              } finally {
                setSavingCookie(false);
              }
            }}
          >
            <Form.Item name="target" label="引擎 / 音源" rules={[{ required: true, message: '请选择目标引擎或音源' }]}>
              <Select showSearch optionFilterProp="label" placeholder="选择独立 Cookie 配置" options={cookieTargets} />
            </Form.Item>
            <Form.Item name="cookieType" label="Cookie 输入方式">
              <Segmented options={[{ label: '字符串', value: 'string' }, { label: '键值对', value: 'pairs' }]} />
            </Form.Item>
            {cookieType === 'pairs' ? (
              <Form.Item
                key="pairs"
                name="pairs"
                label="Cookie 键值对"
                dependencies={['target']}
                extra="空键自动忽略；保存时自动拼接为标准 Cookie 字符串。"
                rules={[{
                  validator: (_, value) => {
                    const checked = validateCookiePairs(value, form.getFieldValue('target'));
                    return checked.ok ? Promise.resolve() : Promise.reject(new Error(checked.message));
                  },
                }]}
              >
                <CookiePairEditor
                  disabled={savingCookie}
                  onInvalidPaste={() =>
                    form.setFields([{ name: 'pairs', errors: ['Cookie 不能包含换行、Tab 或其他控制字符'] }])
                  }
                />
              </Form.Item>
            ) : (
              <Form.Item
                key="string"
                name="cookie"
                label="Cookie"
                dependencies={['target']}
                validateTrigger={['onChange', 'onBlur']}
                extra="格式：key=value; key2=value2。Spotify 支持 JSON 配置。"
                rules={[{
                  validator: (_, value) => {
                    const checked = validateCookie(value, form.getFieldValue('target'));
                    return checked.ok ? Promise.resolve() : Promise.reject(new Error(checked.message));
                  },
                }]}
              >
                <Input.Password
                  autoComplete="off"
                  placeholder="key=value; key2=value2"
                  onPaste={(event) => {
                    const pasted = event.clipboardData.getData('text');
                    if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(pasted)) {
                      event.preventDefault();
                      form.setFields([{ name: 'cookie', errors: ['Cookie 不能包含换行、Tab 或其他控制字符'] }]);
                    }
                  }}
                />
              </Form.Item>
            )}
            <Button type="primary" htmlType="submit" loading={savingCookie}>保存 Cookie</Button>
          </Form>
        </Card>

        <Card title="已配置凭据列表" style={{ borderRadius: 16 }}>
          <Table
            rowKey={(row) => `${row.platform}:${row.adapter}`}
            dataSource={cookies}
            loading={loading}
            scroll={{ x: 520 }}
            pagination={false}
            columns={[
              {
                title: '引擎 / 音源',
                render: (_, row: CookieRow) => <Tag>{cookieKey(row)}{!row.adapter ? '（旧配置）' : ''}</Tag>,
              },
              {
                title: '状态',
                dataIndex: 'enabled',
                render: (enabled: number) => <Tag color={enabled ? 'green' : 'default'}>{enabled ? '启用' : '停用'}</Tag>,
              },
              { title: '更新时间', dataIndex: 'updated_at', render: formatDate },
              {
                title: '操作',
                render: (_, r: CookieRow) => {
                  const targetService = r.adapter === 'kg' || r.adapter === 'kg-lite' || r.adapter === 'wy' || r.adapter === 'qq' ? r.adapter : 'lib';
                  return (
                    <Space>
                      <Button
                        size="small"
                        disabled={!r.enabled || !isAvailable(targetService)}
                        onClick={() => void mutate(`/credentials/${r.platform}/test${suffix(r.adapter)}`, { method: 'POST' })}
                      >
                        检测
                      </Button>
                      <Button
                        size="small"
                        disabled={!r.enabled}
                        onClick={() => void mutate(`/credentials/${r.platform}${suffix(r.adapter)}`, { method: 'DELETE' })}
                      >
                        停用
                      </Button>
                    </Space>
                  );
                },
              },
            ]}
          />
        </Card>
      </Space>

      {loginOpen && (
        <MusicLoginDialog
          onClose={() => setLoginOpen(false)}
          onSaved={() => {
            toast.success('登录成功，凭据已保存');
            refresh();
          }}
        />
      )}
    </main>
  );
}
