import { useState } from 'react';
import { Alert, Button, Input, Modal, QRCode, Select, Space, Typography } from 'antd';
import { request } from '../../api/client';

type Session = { sessionId: string; url?: string; image_url?: string };
const options = [
  { label: '网易云', value: 'wy' }, { label: 'QQ 音乐', value: 'qq' },
  { label: '酷狗', value: 'kg' }, { label: 'Bilibili', value: 'bilibili' },
];

export function MusicLoginDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [token, setToken] = useState('');
  const [platform, setPlatform] = useState('wy');
  const [loginType, setLoginType] = useState('qq');
  const [session, setSession] = useState<Session>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function invoke(check: boolean) {
    setBusy(true); setError('');
    try {
      const result = await request('/music/login/' + (check ? 'check' : 'create'), value => value, {
        method: 'POST', headers: { 'X-Music-Admin-Token': token },
        body: check ? { sessionId: session?.sessionId } : { platform, loginType: platform === 'qq' ? loginType : '' },
      });
      if (!result.success) throw new Error(result.msg);
      if (check) {
        const data = result.data as { status: string };
        setStatus(data.status);
        if (data.status === 'success') { onSaved(); onClose(); }
        else if (['failed', 'expired'].includes(data.status)) setSession(undefined);
      } else {
        setSession(result.data as Session); setStatus('waiting');
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败'); }
    finally { setBusy(false); }
  }
  const image = session?.image_url;
  const safeImage = image && /^(https:\/\/|data:image\/(?:png|jpeg|gif|webp);base64,)/i.test(image);
  return <Modal open title="扫码登录并保存托管凭据" footer={null} onCancel={onClose} destroyOnClose>
    <Space direction="vertical" style={{ width: '100%' }}>
      <Alert type="info" showIcon message="登录仅用于授权账号，管理令牌不会保存在浏览器。扫码完成后点击检测状态。" />
      <Input.Password value={token} autoComplete="off" placeholder="MUSIC_ADMIN_TOKEN" onChange={event => setToken(event.target.value)} />
      <Select value={platform} options={options} style={{ width: '100%' }} disabled={busy || !!session} onChange={setPlatform} />
      {platform === 'qq' && <Select value={loginType} style={{ width: '100%' }} disabled={busy || !!session}
        options={[{ label: 'QQ', value: 'qq' }, { label: '微信', value: 'wx' }]} onChange={setLoginType} />}
      {error && <Alert type="error" showIcon message={error} />}
      {session && <>
        {safeImage ? <img src={image} alt="登录二维码" referrerPolicy="no-referrer" style={{ maxWidth: 220, maxHeight: 220 }} /> :
          session.url ? <QRCode value={session.url} size={200} /> : <Alert type="warning" message="上游未返回二维码" />}
        <Typography.Text>状态：{status}</Typography.Text>
      </>}
      <Space>
        <Button type="primary" loading={busy} disabled={!token || !!session} onClick={() => void invoke(false)}>获取二维码</Button>
        <Button loading={busy} disabled={!token || !session} onClick={() => void invoke(true)}>检测状态</Button>
        {session && <Button disabled={busy} onClick={() => { setSession(undefined); setStatus(''); }}>重新扫码</Button>}
      </Space>
    </Space>
  </Modal>;
}