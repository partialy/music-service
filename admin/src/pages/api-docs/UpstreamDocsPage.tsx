import { useState } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Button, Card, Segmented, Space, Typography } from 'antd';
import { ExternalLink, RefreshCw, BookOpen } from 'lucide-react';
import '../dashboard/dashboard.css';
import './upstreamDocs.css';

type Engine = 'wy' | 'kg' | 'kg-lite' | 'qq';
type View = 'home' | 'docs';
export function UpstreamDocsPage() {
  const [params, setParams] = useSearchParams();
  const engine: Engine = params.get('engine') === 'qq' ? 'qq' : params.get('engine') === 'kg-lite' ? 'kg-lite' : params.get('engine') === 'kg' ? 'kg' : 'wy';
  const view: View = params.get('view') === 'home' ? 'home' : 'docs';
  const [revision, setRevision] = useState(0);
  const src = '/upstream-docs/' + engine + '/' + (view === 'docs' ? 'docs/' : '');
  const change = (nextEngine: Engine, nextView: View) => setParams({ engine: nextEngine, view: nextView });
  return <main className="dashboard-page upstream-docs-page">
    <header className="dashboard-header">
      <div>
        <h1>原版接口文档</h1>
        <Typography.Text type="secondary">查看当前独立音乐引擎内置的原版首页及完整接口说明。</Typography.Text>
      </div>
      <Link to="/api-docs"><Button icon={<BookOpen size={16} />}>统一接口文档</Button></Link>
    </header>
    <Card size="small" className="upstream-docs-card">
      <div className="upstream-docs-toolbar">
        <Space wrap>
          <Segmented<Engine> value={engine} options={[{ label: '网易云 WY', value: 'wy' }, { label: '酷狗 KG', value: 'kg' }, { label: '酷狗概念版', value: 'kg-lite' }, { label: 'QQ 音乐 Python', value: 'qq' }]} onChange={value => change(value, view)} />
          <Segmented<View> value={view} options={[{ label: '服务首页', value: 'home' }, { label: '原版文档', value: 'docs' }]} onChange={value => change(engine, value)} />
        </Space>
        <Space wrap>
          <Button icon={<RefreshCw size={16} />} onClick={() => setRevision(n => n + 1)}>刷新</Button>
          <Button icon={<ExternalLink size={16} />} href={src} target="_blank" rel="noopener noreferrer">新窗口打开</Button>
        </Space>
      </div>
      <iframe key={src + ':' + revision} src={src} title={(engine === 'qq' ? 'QQ 音乐 Python' : engine === 'wy' ? '网易云' : engine === 'kg-lite' ? '酷狗概念版' : '酷狗') + (view === 'docs' ? '原版接口文档' : '服务首页')}
        className="upstream-docs-frame" sandbox="allow-scripts" referrerPolicy="no-referrer" />
    </Card>
  </main>;
}
