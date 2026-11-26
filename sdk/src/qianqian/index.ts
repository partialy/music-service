import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['lossless', 'high', 'standard', 'low'] as const;
export type QianqianQuality = typeof qualities[number] | 'auto';

export function createQianqian(http: MusicServiceTransport) {
  return createGoSource(http, {
    source: 'qianqian', qualities, playbackKeys: [], extraKeys: ['tsid'], urlParamKey: 'tsid', searchTypes: ['song', 'album'],
  });
}
