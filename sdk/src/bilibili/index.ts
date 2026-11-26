import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['hires', 'atmos', 'high', 'standard', 'low'] as const;
export type BilibiliQuality = typeof qualities[number] | 'auto';

export function createBilibili(http: MusicServiceTransport) {
  return createGoSource(http, { source: 'bilibili', qualities, playbackKeys: [], extraKeys: ['bvid', 'cid'], searchTypes: ['song', 'playlist'] });
}
