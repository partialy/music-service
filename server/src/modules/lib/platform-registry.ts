export const plannedPlatforms = ['wy', 'kg', 'kw', 'qq', 'migu', 'qianqian', 'soda',
  'fivesing', 'jamendo', 'joox', 'bilibili', 'apple', 'spotify'] as const;
export const activePlatforms = ['wy', 'kg', 'kw'] as const;
export type Platform = typeof activePlatforms[number];
export const musicActions = ['/song/search', '/song/url', '/song/lyric'] as const;
export type MusicAction = typeof musicActions[number];
export function isPlatform(value: unknown): value is Platform {
  return activePlatforms.some((platform) => platform === value);
}
export function isMusicAction(value: string): value is MusicAction {
  return musicActions.some((action) => action === value);
}
