import React, { useEffect, useState } from 'react';
import { Card, Spin, Typography } from 'antd';
import { ShieldAlert } from 'lucide-react';
import { getEmbedConfig, type EmbedConfigData } from '../api/systemConfig';

type GuardState =
  | { status: 'checking' }
  | { status: 'allowed' }
  | { status: 'blocked'; reason: string };

function isEmbeddedInIframe(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    // 跨域访问 window.top 抛异常同样说明处于 iframe 中
    return true;
  }
}

function getParentOrigins(): string[] {
  const origins: string[] = [];
  const ancestorOrigins = (window.location as Location & { ancestorOrigins?: DOMStringList }).ancestorOrigins;
  if (ancestorOrigins && ancestorOrigins.length > 0) {
    for (let i = 0; i < ancestorOrigins.length; i++) {
      const value = ancestorOrigins[i];
      if (value && value !== 'null') origins.push(value);
    }
    return origins;
  }
  if (document.referrer) {
    try {
      origins.push(new URL(document.referrer).origin);
    } catch {
      // ignore invalid referrer
    }
  }
  return origins;
}

function parseBuildAllowOrigins(): string[] {
  const raw = (import.meta.env.VITE_EMBED_ALLOW_ORIGINS as string | undefined)?.trim();
  if (!raw) return [];
  try {
    const parsed = raw.startsWith('[') ? JSON.parse(raw) : raw.split(',');
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => {
        try {
          return new URL(String(item).trim()).origin;
        } catch {
          return '';
        }
      })
      .filter(Boolean);
  } catch {
    return [];
  }
}

function evaluateEmbedAccess(config: EmbedConfigData): GuardState {
  if (config.allowDirect) {
    return { status: 'allowed' };
  }
  if (!isEmbeddedInIframe()) {
    return {
      status: 'blocked',
      reason: '此管理面板禁止在浏览器中直接打开，请通过已授权的主系统控制台 iframe 内嵌访问。',
    };
  }
  const allowSet = new Set([...config.allowOrigins, ...parseBuildAllowOrigins()]);
  if (allowSet.size === 0) {
    return {
      status: 'blocked',
      reason: '服务端尚未配置允许内嵌的白名单来源（ADMIN_EMBED_ALLOW_ORIGINS）。',
    };
  }
  const parentOrigins = getParentOrigins();
  if (parentOrigins.length === 0) {
    return {
      status: 'blocked',
      reason: '无法校验父级页面来源，请确认主系统未禁用 Referer 或使用支持 ancestorOrigins 的浏览器。',
    };
  }
  const allAllowed = parentOrigins.every((origin) => allowSet.has(origin));
  if (!allAllowed) {
    return {
      status: 'blocked',
      reason: `当前父级来源（${parentOrigins.join(', ')}）不在允许内嵌的白名单中。`,
    };
  }
  return { status: 'allowed' };
}

export function IframeEmbedGuard({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<GuardState>({ status: 'checking' });

  useEffect(() => {
    const controller = new AbortController();
    void getEmbedConfig(controller.signal)
      .then((res) => {
        if (controller.signal.aborted) return;
        if (!res.success) {
          setState({ status: 'blocked', reason: res.msg || '获取嵌入白名单配置失败' });
          return;
        }
        setState(evaluateEmbedAccess(res.data));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState({ status: 'blocked', reason: '无法连接服务端验证内嵌权限' });
      });
    return () => controller.abort();
  }, []);

  if (state.status === 'allowed') {
    return <>{children}</>;
  }

  if (state.status === 'checking') {
    return (
      <div className="page-loading-container">
        <Spin size="large" />
      </div>
    );
  }

  return (
    <main style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: '#f8fafc' }}>
      <Card style={{ width: '100%', maxWidth: 460, borderRadius: 16, textAlign: 'center' }}>
        <div style={{ display: 'inline-flex', padding: 12, borderRadius: 12, background: '#fef2f2', color: '#dc2626', marginBottom: 14 }}>
          <ShieldAlert size={28} />
        </div>
        <Typography.Title level={4} style={{ marginTop: 0, marginBottom: 8 }}>
          仅支持受信任系统内嵌访问
        </Typography.Title>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          {state.reason}
        </Typography.Paragraph>
      </Card>
    </main>
  );
}
