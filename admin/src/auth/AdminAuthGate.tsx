import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Alert, App, Button, Card, Form, Input, Space, Spin, Typography } from 'antd';
import { getApiBaseUrl } from '../api/client';

type Session = { username: string };
type AuthContext = { username: string; logout: () => Promise<void> };
const Context = createContext<AuthContext | null>(null);

async function authRequest(path: 'me' | 'login' | 'logout', body?: unknown, signal?: AbortSignal): Promise<{ status: number; success: boolean; msg: string; data: unknown }> {
  const url = getApiBaseUrl().replace(/\/+$/, '') + '/auth/' + path;
  const res = await fetch(url, { method: path === 'me' ? 'GET' : 'POST', credentials: 'include', cache: 'no-store', signal,
    headers: { Accept: 'application/json', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json();
  if (typeof data?.success !== 'boolean' || typeof data?.msg !== 'string') throw new Error('登录服务响应异常');
  return { ...data, status: res.status };
}
function sessionOf(value: unknown): Session {
  if (!value || typeof value !== 'object' || !('username' in value) || typeof value.username !== 'string') throw new Error('登录信息格式异常');
  return { username: value.username };
}

export function AdminAuthGate({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [checking, setChecking] = useState(true);
  const [checkError, setCheckError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [form] = Form.useForm<{ username: string; password: string }>();
  const generation = useRef(0);
  const { message } = App.useApp();
  async function check(signal?: AbortSignal) {
    const rev = ++generation.current;
    setChecking(true); setCheckError('');
    try {
      const result = await authRequest('me', undefined, signal);
      if (rev !== generation.current || signal?.aborted) return;
      if (result.status === 401) setSession(null);
      else if (result.success) setSession(sessionOf(result.data));
      else throw new Error(result.msg);
    } catch (cause) {
      if (rev === generation.current && !signal?.aborted) {
        setSession(null);
        setCheckError(cause instanceof Error ? cause.message : '连接登录服务失败');
      }
    } finally { if (rev === generation.current && !signal?.aborted) setChecking(false); }
  }
  useEffect(() => {
    const controller = new AbortController();
    void check(controller.signal);
    const expired = () => {
      ++generation.current;
      setSession(null); setChecking(false); setCheckError('');
      setError('登录已失效，请重新登录');
      form.resetFields(['password']);
    };
    window.addEventListener('admin-session-expired', expired);
    return () => { controller.abort(); window.removeEventListener('admin-session-expired', expired); };
  }, [form]);
  async function login(values: { username: string; password: string }) {
    if (busy) return;
    setBusy(true); setError('');
    const rev = ++generation.current;
    try {
      const result = await authRequest('login', values);
      if (rev !== generation.current) return;
      if (!result.success) throw new Error(result.msg);
      setSession(sessionOf(result.data));
    } catch (cause) { if (rev === generation.current) setError(cause instanceof Error ? cause.message : '登录失败'); }
    finally { form.resetFields(['password']); setBusy(false); }
  }
  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await authRequest('logout');
      if (!result.success) throw new Error(result.msg);
      ++generation.current; setSession(null); setError(''); form.resetFields();
    } catch (cause) { message.error(cause instanceof Error ? cause.message : '退出失败，请重试'); }
    finally { setBusy(false); }
  }
  if (session) return <Context.Provider value={{ username: session.username, logout }}>{children}</Context.Provider>;
  return <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 20, background: '#f3f6fa' }}>
    <Card style={{ width: '100%', maxWidth: 420 }}>
      <Space direction="vertical" size="large" style={{ width: '100%' }}>
        <div><Typography.Title level={3} style={{ marginBottom: 4 }}>Music Service</Typography.Title><Typography.Text type="secondary">管理后台登录</Typography.Text></div>
        {checking ? <Spin /> : checkError ? <><Alert type="error" showIcon message={checkError} /><Button block onClick={() => void check()}>重新连接</Button></> :
          <Form form={form} layout="vertical" initialValues={{ username: 'admin' }} onFinish={values => void login(values)}>
            {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} />}
            <Form.Item name="username" label="用户名" rules={[{ required: true, message: '请输入用户名' }]}>
              <Input autoComplete="username" maxLength={128} />
            </Form.Item>
            <Form.Item name="password" label="密码" rules={[{ required: true, message: '请输入密码' }]}>
              <Input.Password autoComplete="current-password" maxLength={1024} />
            </Form.Item>
            <Button type="primary" htmlType="submit" loading={busy} block>登录</Button>
          </Form>}
      </Space>
    </Card>
  </main>;
}
export function useAdminAuth() {
  const value = useContext(Context);
  if (!value) throw new Error('管理会话尚未初始化');
  return value;
}
