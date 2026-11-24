export const plannedPlatforms = ['wy', 'kg', 'kw', 'qq', 'migu', 'qianqian', 'soda',
  'fivesing', 'jamendo', 'joox', 'bilibili', 'apple', 'spotify'] as const;
const songs = ['/song/search', '/song/url', '/song/lyric'] as const;
export const platformActions = {
  wy: [...songs, '/playlist/search', '/playlist/tracks', '/playlist/recommended', '/ranking/list', '/ranking/tracks'],
  kg: [...songs, '/playlist/search', '/playlist/tracks', '/playlist/recommended', '/ranking/list', '/ranking/tracks'],
  kw: [...songs, '/ranking/list', '/ranking/tracks'],
  soda: ['/song/search', '/song/detail', '/song/lyric', '/playlist/search'],
  apple: ['/song/search', '/song/detail', '/song/url'],
  qq: ['/song/search'],
  migu: ['/song/search'],
  fivesing: ['/song/search'],
  joox: ['/song/search'],
  bilibili: ['/song/search', '/song/url', '/song/detail'],
  jamendo: ['/song/search', '/song/url', '/playlist/search'],
} as const;
export type Platform = keyof typeof platformActions;
export type MusicAction = typeof platformActions[Platform][number];
export const activePlatforms = Object.keys(platformActions) as Platform[];
export function isPlatform(value: unknown): value is Platform {
  return typeof value === 'string' && Object.hasOwn(platformActions, value);
}
export function isMusicAction(platform: Platform, value: string): value is MusicAction {
  return (platformActions[platform] as readonly string[]).includes(value);
}
