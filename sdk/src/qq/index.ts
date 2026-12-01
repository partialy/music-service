import { createGoSource } from '../go-source';
import { isRecord, type MusicServiceTransport } from '../transport';

export interface QqStructuredLyrics { format: 'qrc' | 'lrc'; original: string; romanization: string; translation: string }

const qualities = ['master', 'atmos_51', 'atmos', 'lossless', 'ultra', 'high', 'standard'] as const;
export type QqQuality = typeof qualities[number] | 'auto';

export function createQq(http: MusicServiceTransport) {
  const source = createGoSource(http, { source: 'qq', qualities, playbackKeys: [], extraKeys: ['songmid'], urlParamKey: 'songmid' });
  return { ...source, async getLyrics(id: string): Promise<QqStructuredLyrics> {
    const songmid = id.trim();
    if (!songmid) throw new TypeError('?? ID ????');
    const data = await http.post('/api/v1/lib/song/lyric/qq', {platform:'qq',song:{id:songmid,source:'qq',extra:{songmid}}});
    if (!isRecord(data) || (data.format !== 'qrc' && data.format !== 'lrc') || typeof data.original !== 'string' || !data.original.trim() || typeof data.romanization !== 'string' || typeof data.translation !== 'string') throw new Error('QQ ????????');
    return {format:data.format,original:data.original,romanization:data.romanization,translation:data.translation};
  } };
}
