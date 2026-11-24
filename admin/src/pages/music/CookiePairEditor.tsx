import { Button, Input, Space } from 'antd';
import { Plus, Trash2 } from 'lucide-react';
import { emptyCookiePair, type CookiePair } from './cookie-pairs';

type Props = {
  value?: CookiePair[];
  onChange?: (value: CookiePair[]) => void;
  disabled?: boolean;
  onInvalidPaste?: () => void;
};

export function CookiePairEditor({ value, onChange, disabled, onInvalidPaste }: Props) {
  const rows = value?.length ? value : [emptyCookiePair()];
  const nextId = () => Math.max(...rows.map(row => row.id)) + 1;
  const update = (id: number, field: 'key' | 'value', text: string) =>
    onChange?.(rows.map(row => row.id === id ? { ...row, [field]: text } : row));
  const remove = (id: number) => {
    const remaining = rows.filter(row => row.id !== id);
    onChange?.(remaining.length ? remaining : [emptyCookiePair(nextId())]);
  };
  const onPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    if (/[\x00-\x1F\x7F-\x9F\u2028\u2029]/.test(event.clipboardData.getData('text'))) {
      event.preventDefault();
      onInvalidPaste?.();
    }
  };
  return <Space direction="vertical" size={8} style={{ width: '100%' }}>
    {rows.map((row, index) => <div key={row.id}
      style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr) auto', gap: 8, alignItems: 'center' }}>
      <Input value={row.key} onChange={event => update(row.id, 'key', event.target.value)}
        aria-label={'第 ' + (index + 1) + ' 行键名'} placeholder="键名（Key）" autoComplete="off"
        disabled={disabled} onPaste={onPaste} />
      <Input.Password value={row.value} onChange={event => update(row.id, 'value', event.target.value)}
        aria-label={'第 ' + (index + 1) + ' 行值'} placeholder="值（Value，可为空）" autoComplete="off"
        disabled={disabled} onPaste={onPaste} />
      <Button type="text" danger icon={<Trash2 size={16} />} disabled={disabled}
        aria-label={'删除第 ' + (index + 1) + ' 行'} title="删除此行" onClick={() => remove(row.id)} />
    </div>)}
    <Button type="dashed" block icon={<Plus size={16} />} disabled={disabled}
      onClick={() => onChange?.([...rows, emptyCookiePair(nextId())])}>添加键值对</Button>
  </Space>;
}
