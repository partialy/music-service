import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

export type AppleQuality = 'preview' | 'auto';

export function createApple(http: MusicServiceTransport) {
  return createGoSource(http, { source: 'apple', qualities: ['preview'], playbackKeys: ['url'], extraKeys: [], maxSearchLimit: 25 });
}
