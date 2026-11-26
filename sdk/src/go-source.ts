import { isRecord, type MusicServiceTransport } from './transport';

export interface SourceSearchOptions {
  keyword: string;
  type?: 'song' | 'album' | 'playlist';
  /** 默认 1。 */
  page?: number;
  /** 默认 10。 */
  limit?: number;
}

export interface SourcePlayback<Source extends string> {
  id: string;
  source: Source;
  extra?: Readonly<Record<string, string>>;
  album_id?: string;
  url?: string;
  ext?: string;
  size?: number;
  bitrate?: number;
  duration?: number;
}

export interface SourceSong<Source extends string> {
  id: string;
  urlParam: string;
  source: Source;
  name: string;
  singer: string;
  album: string;
  cover: string;
  /** 毫秒。 */
  duration: number;
  vip?: boolean;
  playback: SourcePlayback<Source>;
}

export interface SourceCollection<Source extends string, Type extends 'album' | 'playlist'> {
  type: Type;
  source: Source;
  id: string;
  name: string;
  cover: string;
  creator: string;
  description: string;
  trackCount: number;
  playCount: number;
}

export interface SourceQualityOption<Quality extends string> {
  value: Quality;
  label: string;
  format: string;
  bitrate?: number;
  vip?: boolean;
}

type SearchKind = NonNullable<SourceSearchOptions['type']>;

type SearchOptionsFor<Kind extends SearchKind> = Omit<SourceSearchOptions, 'type'> & {
  type?: Kind;
};

interface SourceConfig<Source extends string, Quality extends string, Kind extends SearchKind, Filters extends object> {
  source: Source;
  qualities: readonly Quality[];
  playbackKeys: readonly (keyof Omit<SourcePlayback<Source>, 'id' | 'source' | 'extra'>)[];
  extraKeys: readonly string[];
  urlParamKey?: string;
  searchTypes?: readonly Kind[];
  searchParams?: (options: Filters) => Record<string, string | undefined>;
  maxSearchLimit?: number;
  maxSearchOffset?: number;
}

const libPath = '/api/v1/lib';

export function createGoSource<Source extends string, Quality extends string, Kind extends SearchKind = SearchKind, Filters extends object = object>(
  http: MusicServiceTransport,
  { source, qualities, playbackKeys, extraKeys, urlParamKey, searchTypes, searchParams,
    maxSearchLimit = 200, maxSearchOffset }: SourceConfig<Source, Quality, Kind, Filters>,
) {
  function search(options: SourceSearchOptions & Filters & { type?: 'song' }): Promise<SourceSong<Source>[]>;
  function search(options: SourceSearchOptions & Filters & { type: Extract<Kind, 'album'> }): Promise<SourceCollection<Source, 'album'>[]>;
  function search(options: SourceSearchOptions & Filters & { type: Extract<Kind, 'playlist'> }): Promise<SourceCollection<Source, 'playlist'>[]>;
  function search(options: SearchOptionsFor<Kind> & Filters): Promise<(SourceSong<Source> | SourceCollection<Source, 'album' | 'playlist'>)[]>;
  async function search(options: SourceSearchOptions & Filters) {
    const { keyword, type = 'song', page, limit } = options;
    const term = keyword.trim();
    if (!term) throw new TypeError('搜索关键词不能为空');
    if (type !== 'song' && type !== 'album' && type !== 'playlist') throw new TypeError('搜索类型无效');
    if (searchTypes && !searchTypes.some(kind => kind === type)) throw new TypeError(`${source} 不支持 ${type} 搜索`);
    validateRange(page, 10_000, '页码');
    validateRange(limit, maxSearchLimit, '每页条数');
    if (maxSearchOffset !== undefined && ((page ?? 1) - 1) * (limit ?? 10) > maxSearchOffset) {
      throw new RangeError(`搜索偏移量最大为 ${maxSearchOffset}`);
    }
    const data = await http.get(`${libPath}/${type}/search`, { ...searchParams?.(options), platform: source, keyword: term, page, limit });
    if (data === null) return [];
    if (!Array.isArray(data)) throw new Error(`${source} 搜索结果格式无效`);
    if (type === 'song') return data.map(toSong);
    return data.map(item => toCollection(item, type));
  }

  async function getUrl(input: string | SourcePlayback<Source>, quality?: Quality | 'auto'): Promise<string> {
    const song = typeof input === 'string' ? { id: input.trim(), source } : input;
    if (song.source !== source || !song.id.trim()) throw new TypeError(`${source} 歌曲标识无效`);
    const body = { platform: source, song };
    const data = quality === undefined
      ? await http.post(`${libPath}/song/url`, body)
      : await http.post(`${libPath}/song/url/quality`, { ...body, quality });
    if (typeof data !== 'string' || !/^https?:\/\//i.test(data) || !URL.canParse(data)) {
      throw new Error(`${source} 未返回有效的播放地址`);
    }
    return data;
  }

  async function listQualities(): Promise<SourceQualityOption<Quality>[]> {
    const data = await http.get(`${libPath}/song/quality`, { platform: source });
    if (!Array.isArray(data)) throw new Error(`${source} 音质列表格式无效`);
    return data.map((item: unknown) => {
      const quality = isRecord(item) ? qualities.find(value => value === item.value) : undefined;
      if (!isRecord(item) || quality === undefined || typeof item.label !== 'string' || typeof item.format !== 'string') {
        throw new Error(`${source} 音质数据格式无效`);
      }
      return {
        value: quality,
        label: item.label,
        format: item.format,
        bitrate: typeof item.bitrate === 'number' ? item.bitrate : undefined,
        vip: typeof item.vip === 'boolean' ? item.vip : undefined,
      };
    });
  }

  function toSong(item: unknown): SourceSong<Source> {
    if (!isRecord(item) || item.source !== source || typeof item.id !== 'string' || !item.id.trim()
      || typeof item.name !== 'string' || typeof item.artist !== 'string' || typeof item.album !== 'string'
      || typeof item.cover !== 'string' || typeof item.duration !== 'number' || !Number.isFinite(item.duration)) {
      throw new Error(`${source} 歌曲数据格式无效`);
    }
    const extra: Record<string, string> = {};
    if (isRecord(item.extra)) {
      for (const key of extraKeys) {
        const value = item.extra[key];
        if (typeof value === 'string' && value) extra[key] = value;
      }
    }
    const playback: SourcePlayback<Source> = { id: item.id, source, extra };
    for (const key of playbackKeys) {
      const value = item[key];
      if (key === 'album_id' || key === 'url' || key === 'ext') {
        if (typeof value === 'string' && value) playback[key] = value;
      } else if (typeof value === 'number' && Number.isFinite(value)) {
        playback[key] = value;
      }
    }
    return {
      id: item.id, source, name: item.name, singer: item.artist, album: item.album, cover: item.cover,
      urlParam: (urlParamKey && extra[urlParamKey]) || item.id, duration: item.duration * 1000,
      vip: typeof item.is_vip === 'boolean' ? item.is_vip : undefined, playback,
    };
  }

  function toCollection<Type extends 'album' | 'playlist'>(item: unknown, type: Type): SourceCollection<Source, Type> {
    if (!isRecord(item) || item.source !== source || typeof item.id !== 'string' || !item.id.trim()
      || typeof item.name !== 'string' || typeof item.cover !== 'string' || typeof item.creator !== 'string'
      || typeof item.description !== 'string' || typeof item.track_count !== 'number' || typeof item.play_count !== 'number') {
      throw new Error(`${source} 专辑或歌单数据格式无效`);
    }
    return { type, source, id: item.id, name: item.name, cover: item.cover, creator: item.creator,
      description: item.description, trackCount: item.track_count, playCount: item.play_count };
  }

  return { search, getUrl, listQualities };
}

function validateRange(value: number | undefined, max: number, name: string): void {
  if (value !== undefined && (!Number.isInteger(value) || value < 1 || value > max)) {
    throw new RangeError(`${name}必须是 1–${max} 的整数`);
  }
}
