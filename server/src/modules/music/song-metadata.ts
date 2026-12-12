import { ApiError } from '../../api/types';
import { record } from './types';

export type NativeSource = 'kg' | 'kg-lite' | 'wy' | 'qq';
export type NativeRead = (path: string, query?: Record<string, string>) => Promise<Record<string, unknown>>;
const list = (value: unknown) => Array.isArray(value) ? value.map(record) : [];
const num = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? value : null;
const text = (value: unknown): string | null => typeof value === 'string' && value.trim() ? value : null;
const bool = (value: unknown): boolean | null => typeof value === 'boolean' ? value : null;
const str = (value: unknown) => String(value ?? '');
const positive = (value: unknown) => { const n = num(value); return n !== null && n > 0 ? n : null; };
function shapeError(): never { throw new ApiError(502, 'upstream', '音源返回的数据不完整或不匹配'); }
function array(value: unknown) { if (!Array.isArray(value)) shapeError(); return list(value); }
function total(value: unknown) { const n = Number(value); if (!Number.isSafeInteger(n) || n < 0) shapeError(); return n; }

type Quality = {
  quality: string; name: string; tier: string; exists: boolean | null;
  size: number | null; bitrate: number | null; sampleRate: number | null;
  format: string | null; hash: string | null;
  needVip: boolean | null; requiredVipType: string | null;
  playable: boolean | null; downloadable: boolean | null; freeListen: boolean | null;
  privilege: number | null; payType: number | null; raw: Record<string, unknown>;
};
function quality(value: string, name: string, tier: string, fields: Partial<Quality>): Quality {
  return { quality: value, name, tier, exists: null, size: null, bitrate: null, sampleRate: null,
    format: null, hash: null, needVip: null, requiredVipType: null, playable: null, downloadable: null,
    freeListen: null, privilege: null, payType: null, raw: {}, ...fields };
}
const kgNames: Record<string, [string, string]> = {
  '128': ['标准','standard'], '320': ['高品质','high'], flac: ['无损','lossless'], high: ['Hi-Res','hires'],
  super: ['DSD','master'], viper_atmos: ['蝰蛇全景声','spatial'], viper_clear: ['蝰蛇超清','spatial'],
  viper_tape: ['蝰蛇母带','master'], multitrack: ['多轨','special'],
};
export function mapKgQuality(hash: string, root: Record<string, unknown>): Quality[] {
  const row = array(root.quality_vip).find(x => str(x.hash).toLowerCase() === hash.toLowerCase());
  if (!row) shapeError();
  const entries = array(row.qualities);
  return Object.entries(kgNames).map(([value, [name, tier]]) => {
    const r = entries.find(x => x.quality === value) ?? {};
    return quality(value, name, tier, { exists: bool(r.exists), size: positive(r.size), bitrate: positive(r.bitrate),
      format: text(r.extname), hash: text(r.hash), needVip: bool(r.need_vip), requiredVipType: text(r.require_vip_type),
      freeListen: bool(r.free_listen), privilege: num(r.privilege), payType: num(r.pay_type),
      raw: r });
  });
}
const wyBase = [
  ['standard','标准','standard','l'], ['higher','较高','high','m'], ['exhigh','极高','high','h'],
  ['lossless','无损','lossless','sq'], ['hires','Hi-Res','hires','hr'],
] as const;
const wySpecial = [
  ['jyeffect','高清臻音','spatial'], ['sky','沉浸环绕声','spatial'], ['dolby','杜比全景声','spatial'],
  ['vivid','臻音全景声','spatial'], ['jymaster','超清母带','master'],
] as const;
export function mapWyQuality(song: Record<string, unknown>, privilege: Record<string, unknown>): Quality[] {
  const max = privilege.maxBrLevel;
  const fields = { raw: { ...privilege }, payType: num(privilege.fee) };
  const base = wyBase.map(([value,name,tier,key]) => {
    const r = record(song[key]);
    const size = positive(r.size), bitrate = positive(r.br);
    return quality(value,name,tier,{ ...fields, exists: size !== null || bitrate !== null ? true : max === value ? true : song[key] === null ? false : null,
      size, bitrate, sampleRate: positive(r.sr), format: null, raw: { ...fields.raw, file: r } });
  });
  return [...base, ...wySpecial.map(([value,name,tier]) => quality(value,name,tier,{ ...fields, exists: max === value || (value === 'dolby' && (Number(song.mark) & 262144) !== 0) ? true : null }))];
}
const qqFields = [
  ['aac_48','AAC 48K','low','size_48aac','m4a'], ['aac_96','AAC 96K','low','size_96aac','m4a'],
  ['ogg_96','OGG 96K','low','size_96ogg','ogg'], ['standard','标准 MP3','standard','size_128mp3','mp3'],
  ['aac_192','AAC 192K','high','size_192aac','m4a'], ['ogg_192','OGG 192K','high','size_192ogg','ogg'],
  ['high','MP3 320K','high','size_320mp3','mp3'], ['ogg_320','OGG 320K','high',3,'ogg'],
  ['ultra','OGG 640K','lossless',5,'ogg'], ['lossless','SQ 无损','lossless','size_flac','flac'],
  ['master','臻品母带','master',0,'flac'], ['atmos','臻品音质 2.0','spatial',1,'flac'],
  ['atmos_51','臻品全景声 5.1','spatial',2,'flac'], ['atmos_71','臻品全景声 7.1','spatial',6,'ogg'],
  ['dolby','杜比全景声','spatial','size_dolby','mp4'], ['nac','AI Codec','special',7,'nac'],
  ['dts_x','DTS:X','spatial',9,'mp4'],
] as const;
export function mapQqQuality(song: Record<string, unknown>): Quality[] {
  const file = record(song.file);
  if (!Object.keys(file).length) shapeError();
  return qqFields.map(([value,name,tier,field,format]) => {
    const rawSize = typeof field === 'number' ? (Array.isArray(file.size_new) ? file.size_new[field] : undefined) : file[field];
    const size = positive(rawSize);
    return quality(value,name,tier,{ exists: typeof rawSize === 'number' ? rawSize > 0 : null, size, format,
      raw: { pay: record(song.pay), sa: song.sa ?? null, vs: song.vs ?? null, media_mid: file.media_mid ?? null, size: rawSize ?? null } });
  });
}
export async function querySongQualities(source: NativeSource, ids: string[], read: NativeRead, extra: Record<string,string> = {}) {
  if (source === 'kg' || source === 'kg-lite') {
    const root = await read('/privilege/lite', { ...extra, hash: ids.join(','), qualities: 'all' });
    return ids.map(songId => ({ source, songId, qualities: mapKgQuality(songId, root) }));
  }
  if (source === 'wy') {
    const root = await read('/song/detail', { ids: ids.join(',') });
    const songs = array(root.songs), privileges = list(root.privileges);
    return ids.map(songId => {
      const song = songs.find(x => str(x.id) === songId); if (!song) shapeError();
      return { source, songId, qualities: mapWyQuality(song, privileges.find(x => str(x.id) === songId) ?? record(song.privilege)) };
    });
  }
  // Single GET is supported by the native QQ gateway; bounded batch uses the same read operation.
  const result = [];
  for (const songId of ids) {
    const root = await read('/song/query_song', { value: songId });
    const song = array(record(root.data).tracks).find(x => str(x.id) === songId || str(x.mid) === songId);
    if (!song) shapeError();
    result.push({ source, songId, qualities: mapQqQuality(song) });
  }
  return result;
}

function normalizeSong(source: NativeSource, item: Record<string, unknown>) {
  const kg = source === 'kg' || source === 'kg-lite';
  const album = record(kg ? item.albuminfo : source === 'wy' ? item.al : item.album);
  const singers = list(kg ? item.singerinfo : source === 'wy' ? item.ar : item.singer);
  const id = str(kg ? item.hash : source === 'qq' ? item.mid : item.id);
  if (!id) shapeError();
  return { source, id, name: str(item.songname ?? item.name ?? item.title), singer: singers.map(s => str(s.name ?? s.singername)).filter(Boolean).join(' / '),
    album: str(album.name ?? album.albumname ?? item.albumname), cover: str(album.picUrl ?? album.picurl ?? item.cover ?? ''),
    duration: Number(kg ? item.timelen : source === 'wy' ? item.dt : Number(item.interval ?? 0) * 1000) || 0,
    playback: kg ? { hash: id, album_id: item.album_id ?? null, album_audio_id: item.mixsongid ?? null } :
      source === 'qq' ? { mid: id, song_id: item.id, media_mid: record(item.file).media_mid, song_type: item.type, album_mid: album.mid } : { id },
  };
}
export async function queryFavoriteSongs(source: NativeSource, offset: number, limit: number, read: NativeRead, ownerId?: string) {
  let items: Record<string, unknown>[] = [], count = 0;
  if (source === 'wy') {
    const account = record((await read('/user/account')).account);
    const uid = str(account.id); if (!/^\d+$/.test(uid)) throw new ApiError(401,'credentials','请登录个人音源账号');
    const ids = (await read('/likelist', { uid })).ids;
    if (!Array.isArray(ids) || ids.some(id => !/^\d+$/.test(str(id)))) shapeError();
    count = ids.length;
    const pageIds = ids.slice(offset, offset + limit).map(str);
    if (pageIds.length) {
      const songs = array((await read('/song/detail', { ids: pageIds.join(',') })).songs);
      items = pageIds.map(id => { const item = songs.find(s => str(s.id) === id); if (!item) shapeError(); return item; });
    }
  } else {
    const first = Math.floor(offset / limit) + 1, skip = offset % limit;
    let readPage: (page: number) => Promise<{ items: Record<string,unknown>[]; count: number }>;
    if (source === 'qq') {
      if (!ownerId || !/^\d{1,30}$/.test(ownerId)) throw new ApiError(401,'credentials','请登录个人 QQ 账号');
      const session = record((await read('/login/check_expired')).data);
      if (session.expired !== false) throw new ApiError(401,'credentials','QQ 音源账号登录已失效');
      // Resolve dirid=201 from the authenticated account instead of trusting a caller-supplied euin.
      const created = array(record((await read('/user/' + ownerId + '/created_songlists')).data).playlists);
      const liked = created.find(p => Number(p.dirid) === 201 && str(p.uin).replace(/^o/i,'').replace(/^0+/,'') === ownerId);
      const id = str(liked?.id); if (!/^\d+$/.test(id)) shapeError();
      const info = record((await read('/songlist/' + id + '/detail', { num:'1',page:'1' })).data);
      const creator = record(record(info.info).creator);
      if (str(creator.musicid) !== ownerId) shapeError();
      const euin = str(creator.encrypt_uin);
      readPage = async page => {
        const path = /^[A-Za-z0-9_+\/=.-]{1,128}$/.test(euin) ? '/user/' + encodeURIComponent(euin) + '/fav/songs' : '/songlist/' + id + '/detail';
        const d = record((await read(path, { num: str(limit), page: str(page) })).data);
        return { items: array(d.songs), count: total(d.total) };
      };
    } else {
      let liked: Record<string, unknown> | undefined;
      for (let page = 1; page <= 20; page++) {
        const d = record((await read('/user/playlist', { page: str(page), pagesize: '100' })).data);
        const all = array(d.info);
        liked = all.find(p => Number(p.is_def) === 2 && Number(p.type) === 0);
        if (liked || all.length < 100) break;
      }
      const listid = str(liked?.listid); if (!/^\d+$/.test(listid)) shapeError();
      readPage = async page => {
        const d = record((await read('/playlist/track/all/new', { listid, type:'0', page:str(page), pagesize:str(limit) })).data);
        return { items: array(d.info ?? d.songs), count: total(d.count) };
      };
    }
    const a = await readPage(first);
    count = a.count;
    items = a.items.slice(skip);
    if (items.length < limit && offset + items.length < count) {
      const b = await readPage(first + 1);
      items = [...items, ...b.items].slice(0,limit);
    }
    if (items.length !== Math.min(limit, Math.max(0,count-offset))) shapeError();
  }
  return { source, list: items.map(item => normalizeSong(source,item)), total: count, offset, limit, hasMore: offset + items.length < count };
}
