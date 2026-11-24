export const platforms = ['wy', 'kg', 'kw', 'qq', 'migu', 'qianqian', 'soda',
  'fivesing', 'jamendo', 'joox', 'bilibili', 'apple', 'spotify'] as const;
export type Platform = typeof platforms[number];
export function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && (platforms as readonly string[]).includes(value);
}
export function canonicalPlatform(value: unknown): Platform | undefined {
  const aliases: Record<string, Platform> = { netease: 'wy', kugou: 'kg', kuwo: 'kw' };
  return isPlatform(value) ? value : typeof value === 'string' && Object.hasOwn(aliases, value) ? aliases[value] : undefined;
}
