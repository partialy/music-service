import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Input, Space, Typography } from 'antd';
import type { ApiDocDetail } from '../../api/apiDocs';
import { JsonCodeBlock } from './JsonCodeBlock';

interface TestResponse {
  status: number;
  elapsed: number;
  body: string;
  json: boolean;
}

export function canTryMusic(doc: ApiDocDetail): boolean {
  return doc.method === 'GET' && /^client\/music-(lib|kg|proxy)\//.test(doc.docPath) &&
    /^\/api\/v1\/(?:proxy\/)?(?:lib|kg)\/[a-z0-9]+(?:\/[a-z0-9]+)*$/.test(doc.path);
}

export function MusicApiTester({ doc }: { doc: ApiDocDetail }) {
  const examples = [...doc.content.matchAll(/^`{3}http\r?\nGET ([^\r\n]+)/gm)]
    .map((match) => match[1]?.trim().split('?') ?? [])
    .filter(([path, query]) => path === doc.path && Boolean(query))
    .map(([, query]) => query!);
  const uniqueExamples = [...new Set(examples)];
  const [query, setQuery] = useState(uniqueExamples[0] ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<TestResponse>();
  const current = useRef<AbortController>();
  useEffect(() => () => current.current?.abort(), []);

  async function send() {
    if (current.current || !canTryMusic(doc)) return;
    const params = new URLSearchParams(query.trim().replace(/^\?/, ''));
    if ([...params.keys()].some((key) => /cookie|token|password|authorization/i.test(key))) {
      setResult(undefined);
      setError('试调参数中请勿填写凭据。代理接口读取后台配置的托管 Cookie。');
      return;
    }
    const url = new URL(doc.path, window.location.origin);
    url.search = params.toString();
    const controller = new AbortController();
    current.current = controller;
    const timer = window.setTimeout(() => controller.abort('timeout'), 45_000);
    setLoading(true);
    setError('');
    setResult(undefined);
    const started = performance.now();
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        redirect: 'error',
        signal: controller.signal,
      });
      const body = await response.text();
      const limit = 150_000;
      const truncated = body.length > limit;
      const json = !truncated && response.headers.get('content-type')?.includes('application/json') === true;
      setResult({ status: response.status, elapsed: Math.round(performance.now() - started),
        body: truncated ? body.slice(0, limit) + '\n…响应预览已截断' : json ? JSON.stringify(JSON.parse(body), null, 2) : body,
        json });
    } catch (cause) {
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') {
        setError(controller.signal.aborted ? '请求超时' : cause instanceof Error ? cause.message : '请求失败');
      }
    } finally {
      window.clearTimeout(timer);
      if (current.current === controller) current.current = undefined;
      if (!controller.signal.aborted || controller.signal.reason === 'timeout') setLoading(false);
    }
  }

  return <Card size="small" title="试调接口" style={{ marginTop: 20 }}>
    <Space direction="vertical" style={{ width: '100%' }}>
      <Typography.Text code>GET {doc.path}</Typography.Text>
      {uniqueExamples.length > 1 && <Space wrap>
        {uniqueExamples.map((example, index) => <Button key={example} size="small" disabled={loading}
          onClick={() => setQuery(example)}>{'示例 ' + (new URLSearchParams(example).get('platform') ?? String(index + 1))}</Button>)}
      </Space>}
      <label htmlFor="music-api-query">查询参数</label>
      <Input id="music-api-query" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder="例如 platform=wy&keyword=晴天" onPressEnter={() => void send()} />
      <Button type="primary" loading={loading} onClick={() => void send()}>发送请求</Button>
      {error && <Alert type="error" showIcon message={error} />}
      {result && <JsonCodeBlock label={`HTTP ${result.status} · ${result.elapsed} ms`}
        value={result.body} json={result.json} />}
    </Space>
  </Card>;
}
