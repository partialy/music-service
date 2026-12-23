import { useEffect, useState } from 'react';
import { Alert, Modal, Spin, Typography } from 'antd';
import { getGatewayLogDetail, type GatewayLogItem } from '../../api/systemConfig';

export function GatewayErrorDetailDialog({ row, onClose }: { row: GatewayLogItem; onClose: () => void }) {
  const [detail, setDetail] = useState<Record<string, unknown>>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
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
  }, [row.id]);

  return (
    <Modal title="错误请求详情" open onCancel={onClose} footer={null} width={920}>
      <Typography.Text type="secondary">{row.method} {row.path} · HTTP {row.status} · {row.req_id}</Typography.Text>
      {error && <Alert type="error" message={error} showIcon style={{ marginTop: 16 }} />}
      {loading ? (
        <div style={{ padding: '40px 0', textAlign: 'center' }}><Spin /></div>
      ) : detail ? (
        <pre style={{ marginTop: 16, maxHeight: '65vh', overflow: 'auto', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {JSON.stringify(detail, null, 2)}
        </pre>
      ) : null}
    </Modal>
  );
}
