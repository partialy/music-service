import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['hires', 'lossless', 'spatial', 'high', 'higher', 'standard', 'preview'] as const;
export type SodaQuality = typeof qualities[number] | 'auto';

export function createSoda(http: MusicServiceTransport) {
  return createGoSource(http, {
    source: 'soda', qualities, playbackKeys: ['url', 'ext', 'size', 'bitrate', 'duration'],
    extraKeys: ['track_id', 'quality'], urlParamKey: 'track_id',
  });
}
