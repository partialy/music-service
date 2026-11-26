import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['high', 'higher', 'standard'] as const;
export type FivesingQuality = typeof qualities[number] | 'auto';

export function createFivesing(http: MusicServiceTransport) {
  return createGoSource(http, { source: 'fivesing', qualities, playbackKeys: [], extraKeys: ['songid', 'songtype'], searchTypes: ['song', 'playlist'] });
}
