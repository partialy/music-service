import { useEffect, useState } from 'react';
import { Alert, Drawer, Spin, Typography } from 'antd';
import { getGatewayLogDetail, type GatewayLogItem } from '../../api/systemConfig';

export function GatewayErrorDetailDialog({ row, onClose }: { row?: GatewayLogItem; onClose: () => void }) {
  const [detail, setDetail] = useState<Record<string, unknown>>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!row) {
      setDetail(undefined);
      setError('');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setDetail(undefined);
    setError('');
    setLoading(true);
    void getGatewayLogDetail(row.id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (!result.success) throw new Error(result.msg);
        setDetail(result.data);
      })
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setError(cause instanceof Error ? cause.message : '加载请求详情失败');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [row?.id]);

  return (
    <Drawer
      title="错误请求详情"
      placement="right"
      open={Boolean(row)}
      onClose={onClose}
      width="min(760px, 92vw)"
    >
      {row && (
        <div style={{ marginBottom: 16 }}>
          <Typography.Text type="secondary">
            {row.method} {row.path} · HTTP {row.status} ·{' '}
          </Typography.Text>
          <Typography.Text code copyable={{ text: row.req_id }}>
            {row.req_id}
          </Typography.Text>
        </div>
      )}
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
      {loading ? (
        <div style={{ padding: '48px 0', textAlign: 'center' }}><Spin /></div>
      ) : detail ? (
        <pre
          style={{
            margin: 0,
            padding: 16,
            borderRadius: 12,
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            overflow: 'auto',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere',
            fontSize: 12,
            lineHeight: 1.6,
          }}
        >
          {JSON.stringify(detail, null, 2)}
        </pre>
      ) : null}
    </Drawer>
  );
}
