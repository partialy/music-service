import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

export type SpotifyQuality = 'preview' | 'auto';

export function createSpotify(http: MusicServiceTransport) {
  return createGoSource(http, {
    source: 'spotify', qualities: ['preview'], playbackKeys: ['url'], extraKeys: [], maxSearchLimit: 10, maxSearchOffset: 1000,
  });
}
