import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Card,
  Col,
  Form,
  Input,
  InputNumber,
  Row,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { RefreshCw, Save } from 'lucide-react';
import { getOperationLogs, type OperationLogItem } from '../../api/operationLogs';
import { getGatewayConfig, updateGatewayConfig, type GatewayConfigData } from '../../api/systemConfig';
import { formatDateTime } from '../../utils/dateTime';
import '../dashboard/dashboard.css';
import { ServerStatusSection } from './ServerStatusSection';

export function GatewaySettingsPage() {
  const { message } = App.useApp();
  const [form] = Form.useForm<GatewayConfigData>();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [opLogs, setOpLogs] = useState<{ list: OperationLogItem[]; total: number }>({ list: [], total: 0 });
  const [opPage, setOpPage] = useState(1);

  const loadAll = useCallback(async (page = opPage) => {
    setLoading(true);
    setError('');
    try {
      const [cfgRes, opRes] = await Promise.all([
        getGatewayConfig(),
        getOperationLogs({ offset: (page - 1) * 10, limit: 10 }),
      ]);
      if (!cfgRes.success) throw new Error(cfgRes.msg);
      form.setFieldsValue(cfgRes.data);
      if (opRes.success) setOpLogs({ list: opRes.data.list, total: opRes.data.total });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '读取网关配置失败');
    } finally {
      setLoading(false);
    }
  }, [form, opPage]);

  useEffect(() => { void loadAll(opPage); }, [loadAll, opPage]);

  const onSave = async (values: GatewayConfigData) => {
    setSaving(true);
    try {
      const res = await updateGatewayConfig(values);
      if (!res.success) throw new Error(res.msg);
      form.setFieldsValue(res.data);
      message.success('网关配置已保存并立即生效');
      void loadAll(1);
    } catch (cause) {
      message.error(cause instanceof Error ? cause.message : '保存失败');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div>
          <div className="dashboard-eyebrow">GATEWAY SETTINGS</div>
          <h1>网关配置</h1>
        </div>
        <Button icon={<RefreshCw size={15} />} loading={loading} onClick={() => void loadAll(opPage)}>
          刷新
        </Button>
      </header>

      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}

      <Space direction="vertical" size={20} style={{ width: '100%' }}>
        <Card title="缓存、日志与限流策略" style={{ borderRadius: 16 }}>
          <Form form={form} layout="vertical" onFinish={(v) => void onSave(v)} disabled={loading || saving}>
            <Row gutter={[16, 8]}>
              <Col xs={24} md={8}>
                <Form.Item name="cacheEnabled" label="启用内存响应缓存" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="consoleLogEnabled" label="输出控制台访问日志" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
              <Col xs={24} md={8}>
                <Form.Item name="rateLimitEnabled" label="启用公开入口限流" valuePropName="checked">
                  <Switch />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={[16, 8]}>
              <Col xs={12} md={6}>
                <Form.Item name="cacheStaticTtlSec" label="准静态元数据 TTL (秒)" rules={[{ required: true }]}>
                  <InputNumber min={0} max={86400} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item name="cacheSearchTtlSec" label="搜索 / 详情 TTL (秒)" rules={[{ required: true }]}>
                  <InputNumber min={0} max={86400} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item name="cachePlayUrlTtlSec" label="播放地址 TTL (秒，0=不缓存)" rules={[{ required: true }]}>
                  <InputNumber min={0} max={600} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item name="cacheDefaultTtlSec" label="默认只读 TTL (秒)" rules={[{ required: true }]}>
                  <InputNumber min={0} max={86400} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>

            <Row gutter={[16, 8]}>
              <Col xs={12} md={6}>
                <Form.Item name="logRetentionDays" label="日志保留天数" rules={[{ required: true }]}>
                  <InputNumber min={1} max={365} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={12} md={6}>
                <Form.Item name="rateLimitMax" label="窗口最大请求数" rules={[{ required: true }]}>
                  <InputNumber min={10} max={100000} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item name="rateLimitWindowMs" label="限流时间窗口 (毫秒)" rules={[{ required: true }]}>
                  <InputNumber min={1000} max={3600000} step={1000} style={{ width: '100%' }} />
                </Form.Item>
              </Col>
            </Row>

            <Form.Item
              name="consoleLogFormat"
              label="控制台日志模板"
              extra="支持占位符：${time} ${reqId} ${service} ${platform} ${mode} ${method} ${path} ${status} ${cache} ${duration} ${upstream} ${ip}"
              rules={[{ required: true }]}
            >
              <Input />
            </Form.Item>

            <Button type="primary" htmlType="submit" icon={<Save size={15} />} loading={saving}>
              保存网关配置
            </Button>
          </Form>
        </Card>

        <ServerStatusSection />

        <Card title="近期操作审计日志" style={{ borderRadius: 16 }}>
          <Table
            rowKey="id"
            size="small"
            dataSource={opLogs.list}
            pagination={{
              current: opPage,
              pageSize: 10,
              total: opLogs.total,
              showSizeChanger: false,
              onChange: setOpPage,
            }}
            columns={[
              { title: '时间', dataIndex: 'createdAt', width: 170, render: formatDateTime },
              { title: '模块', dataIndex: 'module', width: 110, render: (v: string) => <Tag>{v}</Tag> },
              { title: '动作', dataIndex: 'action', width: 90 },
              { title: '摘要', dataIndex: 'summary' },
              {
                title: 'IP',
                dataIndex: 'ip',
                width: 130,
                render: (v: string | null) => <Typography.Text type="secondary">{v || '—'}</Typography.Text>,
              },
            ]}
          />
        </Card>
      </Space>
    </main>
  );
}
