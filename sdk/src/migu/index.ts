import { createGoSource } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['master', 'spatial', 'hires', 'lossless', 'high', 'standard', 'low'] as const;
export type MiguQuality = typeof qualities[number] | 'auto';

export function createMigu(http: MusicServiceTransport) {
  return createGoSource(http, {
    source: 'migu', qualities, playbackKeys: ['album_id', 'ext', 'size'],
    extraKeys: ['content_id', 'resource_type', 'format_type', 'copyright_id', 'song_id', 'album_id'],
  });
}
