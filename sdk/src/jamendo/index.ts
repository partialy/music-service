import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['lossless', 'high', 'higher', 'standard', 'low'] as const;
export type JamendoQuality = typeof qualities[number] | 'auto';

export function createJamendo(http: MusicServiceTransport) {
  return createGoSource(http, { source: 'jamendo', qualities, playbackKeys: ['url'], extraKeys: ['track_id'], urlParamKey: 'track_id' });
}
