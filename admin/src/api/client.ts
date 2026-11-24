export async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api/v1/admin' + path, {
    ...options,
    headers: { ...(options?.body ? { 'Content-Type': 'application/json' } : {}), ...options?.headers },
  });
  const result = await response.json() as { success: boolean; msg: string; data: T };
  if (!response.ok || !result.success) throw new Error(result.msg || '请求失败');
  return result.data;
}
