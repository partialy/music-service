// Platform identifiers used by existing credential records; not an availability list.
export const platforms = ['wy', 'kg', 'kw', 'qq', 'migu', 'qianqian', 'soda',
  'fivesing', 'jamendo', 'joox', 'bilibili', 'apple', 'spotify'] as const;
export type Platform = typeof platforms[number];
export function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && (platforms as readonly string[]).includes(value);
}