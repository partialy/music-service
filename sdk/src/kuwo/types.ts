/** 结构与 yixi 的 Song 兼容，duration 单位为毫秒。 */
export interface KuwoSong {
  id: string;
  urlParam: string;
  name: string;
  singer: string;
  album: string;
  cover: string;
  duration: number;
  source: 'kw';
}

interface KuwoCollection<Type extends 'album' | 'playlist'> {
  type: Type;
  id: string;
  name: string;
  cover: string;
  creator: string;
  description: string;
  trackCount: number;
  playCount: number;
  source: 'kw';
}

export type KuwoAlbum = KuwoCollection<'album'>;
export type KuwoPlaylist = KuwoCollection<'playlist'>;

export interface KuwoSearchOptions {
  keyword: string;
  /** 默认搜索歌曲。 */
  type?: 'song' | 'album' | 'playlist';
  /** 从 1 开始，默认 1。 */
  page?: number;
  /** 每页最多请求的结果数，默认 10，范围 1–200。 */
  limit?: number;
}

export type KuwoQualityValue = 'standard' | 'high' | 'lossless' | 'hires';

/** Go 所接受且酷我实现支持的规范值及别名。 */
export type KuwoQuality = KuwoQualityValue | 'auto'
  | '128' | '128k' | 'm500' | 'pq'
  | '320' | '320k' | 'm800' | 'hq' | 'exhigh' | 'highest'
  | 'flac' | 'f000'
  | 'hi_res' | 'hi-res' | '24bit' | 'sq' | 'zq' | 'zq24';

export interface KuwoQualityOption {
  value: KuwoQualityValue;
  label: string;
  format: 'mp3' | 'flac';
  /** 码率，单位 kbps。 */
  bitrate?: number;
  vip?: boolean;
}
