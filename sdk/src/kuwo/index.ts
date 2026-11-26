import { isRecord, type MusicServiceTransport } from '../transport';
import type { KuwoAlbum, KuwoPlaylist, KuwoQuality, KuwoQualityOption, KuwoSearchOptions, KuwoSong } from './types';

export type { KuwoAlbum, KuwoPlaylist, KuwoQuality, KuwoQualityOption, KuwoQualityValue, KuwoSearchOptions, KuwoSong } from './types';

const libPath = '/api/v1/lib';

export function createKuwo(http: MusicServiceTransport) {
  function search(options: KuwoSearchOptions & { type?: 'song' }): Promise<KuwoSong[]>;
  function search(options: KuwoSearchOptions & { type: 'album' }): Promise<KuwoAlbum[]>;
  function search(options: KuwoSearchOptions & { type: 'playlist' }): Promise<KuwoPlaylist[]>;
  function search(options: KuwoSearchOptions): Promise<(KuwoSong | KuwoAlbum | KuwoPlaylist)[]>;
  async function search({ keyword, type = 'song', page, limit }: KuwoSearchOptions) {
    const term = keyword.trim();
    if (!term) throw new TypeError('搜索关键词不能为空');
    if (type !== 'song' && type !== 'album' && type !== 'playlist') throw new TypeError('酷我搜索类型无效');
    if (page !== undefined && (!Number.isInteger(page) || page < 1 || page > 10_000)) {
      throw new RangeError('酷我搜索页码必须是 1–10000 的整数');
    }
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 200)) {
      throw new RangeError('酷我搜索每页条数必须是 1–200 的整数');
    }

    const data = await http.get(`${libPath}/${type}/search`, { platform: 'kw', keyword: term, page, limit });
    if (data === null) return [];
    if (!Array.isArray(data)) throw new Error('酷我搜索结果格式无效');
    if (type === 'song') return data.map(toSong);
    return data.map(item => toCollection(item, type));
  }

  async function getUrl(urlParam: string, quality?: KuwoQuality): Promise<string> {
    const id = urlParam.trim();
    if (!id) throw new TypeError('酷我歌曲 ID 不能为空');

    const body = { platform: 'kw', song: { id, source: 'kuwo' } };
    const data = quality === undefined
      ? await http.post(`${libPath}/song/url`, body)
      : await http.post(`${libPath}/song/url/quality`, { ...body, quality });
    if (typeof data !== 'string' || !/^https?:\/\//i.test(data) || !URL.canParse(data)) {
      throw new Error('酷我未返回有效的播放地址');
    }
    return data;
  }

  async function listQualities(): Promise<KuwoQualityOption[]> {
    const data = await http.get(`${libPath}/song/quality`, { platform: 'kw' });
    if (!Array.isArray(data)) throw new Error('酷我音质列表格式无效');
    return data.map(toQualityOption);
  }

  return { search, getUrl, listQualities };
}

function toSong(data: unknown): KuwoSong {
  if (!isRecord(data) || data.source !== 'kuwo' || typeof data.id !== 'string' || !data.id.trim()
    || typeof data.name !== 'string' || typeof data.artist !== 'string' || typeof data.album !== 'string'
    || typeof data.cover !== 'string' || typeof data.duration !== 'number' || !Number.isFinite(data.duration)) {
    throw new Error('酷我歌曲数据格式无效');
  }
  const rid = isRecord(data.extra) ? data.extra.rid : undefined;
  return {
    id: data.id,
    urlParam: typeof rid === 'string' && rid.trim() ? rid : data.id,
    name: data.name,
    singer: data.artist,
    album: data.album,
    cover: data.cover,
    duration: data.duration * 1000,
    source: 'kw',
  };
}

function toCollection<Type extends 'album' | 'playlist'>(data: unknown, type: Type) {
  if (!isRecord(data) || data.source !== 'kuwo' || typeof data.id !== 'string' || !data.id.trim()
    || typeof data.name !== 'string' || typeof data.cover !== 'string' || typeof data.creator !== 'string'
    || typeof data.description !== 'string' || typeof data.track_count !== 'number' || typeof data.play_count !== 'number') {
    throw new Error('酷我专辑或歌单数据格式无效');
  }
  return {
    type,
    id: data.id,
    name: data.name,
    cover: data.cover,
    creator: data.creator,
    description: data.description,
    trackCount: data.track_count,
    playCount: data.play_count,
    source: 'kw' as const,
  };
}

function toQualityOption(data: unknown): KuwoQualityOption {
  if (!isRecord(data)) throw new Error('酷我音质数据格式无效');
  const { value, label, format, bitrate, vip } = data;
  if ((value !== 'standard' && value !== 'high' && value !== 'lossless' && value !== 'hires')
    || typeof label !== 'string' || (format !== 'mp3' && format !== 'flac')
    || (bitrate !== undefined && typeof bitrate !== 'number') || (vip !== undefined && typeof vip !== 'boolean')) {
    throw new Error('酷我音质数据格式无效');
  }
  return { value, label, format, bitrate, vip };
}
