import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['master', 'atmos_51', 'atmos', 'lossless', 'ultra', 'high', 'standard'] as const;
export type QqQuality = typeof qualities[number] | 'auto';

export function createQq(http: MusicServiceTransport) {
  return createGoSource(http, { source: 'qq', qualities, playbackKeys: [], extraKeys: ['songmid'], urlParamKey: 'songmid' });
}
