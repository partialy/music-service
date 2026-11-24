import { randomUUID } from 'node:crypto';
import { searchSodaTrack } from './soda-search';
import { ApiError } from '../../api/types';
import { callKg } from '../kg/gateway';
import { record, upstreamResult, type Cookies, type Inputs, type Result } from '../music/types';
import { jamendoRequest, publicSearch } from './public-search';
import type { MusicAction, Platform } from './platform-registry';

const wyQuality: Record<string, string> = {
  auto: 'standard', standard: 'standard', higher: 'higher', exhigh: 'exhigh', lossless: 'lossless',
  hires: 'hires', jyeffect: 'jyeffect', sky: 'sky', jymaster: 'jymaster',
};

function required(input: Inputs, key: string): string {
  const value = input[key];
  if (typeof value !== 'string' || !value.trim() || value.length > 300) {
    throw new ApiError(400, 'input', 'Invalid ' + key);
  }
  return value.trim();
}

export async function callPlatform(platform: Platform, action: MusicAction, input: Inputs,
  cookies: Cookies, timeout: number): Promise<Result> {
  if (platform === 'soda') return callSoda(action, input, cookies, timeout);
  if (platform === 'apple') return callApple(action, input, timeout);
  if (!action.startsWith('/song/')) return browsePlatform(platform, action, input, cookies, timeout);
  const id = action === '/song/search' ? required(input, 'keyword') : required(input, 'id');
  if (action === '/song/search') {
    const target = publicSearch(platform, id);
    if (target) return requestPlatform(makeUrl(target.endpoint, target.query), cookies, timeout, target.headers);
  }
  if (platform === 'jamendo' && action === '/song/url') {
    if (!/^\d+$/.test(id)) throw new ApiError(400, 'input', 'Invalid Jamendo track ID');
    requireAutoQuality(input);
    const target = jamendoRequest('/api/tracks', { id });
    const result = await requestPlatform(makeUrl(target.endpoint, target.query), cookies, timeout, target.headers);
    if (result.outcome !== 'success') return result;
    const track = Array.isArray(result.data) ? record(result.data[0]) : {};
    const streams = [...Object.values(record(track.stream)), ...Object.values(record(track.download))];
    return streams.some((url) => typeof url === 'string' && url) ? result : { ...result, outcome: 'upstream' };
  }
  if (platform === 'bilibili' && (action === '/song/detail' || action === '/song/url')) {
    const detailUrl = makeUrl('https://api.bilibili.com/x/web-interface/view', { bvid: id });
    if (!/^BV[a-zA-Z0-9]{10}$/.test(id)) throw new ApiError(400, 'input', 'Invalid BVID');
    const headers = { Referer: 'https://www.bilibili.com/' };
    if (action === '/song/detail') return requestPlatform(detailUrl, cookies, timeout, headers);

    requireAutoQuality(input);
    let cid = input.cid;
    if (cid === undefined) {
      const detail = await requestPlatform(detailUrl, cookies, timeout, headers);
      if (detail.outcome !== 'success') return detail;
      cid = String(record(record(detail.data).data).cid ?? '');
      if (!/^\d+$/.test(String(cid))) return { ...detail, outcome: 'upstream' };
    }
    if (typeof cid !== 'string' || !/^\d+$/.test(cid)) throw new ApiError(400, 'input', 'Invalid CID');
    const playbackUrl = makeUrl('https://api.bilibili.com/x/player/playurl', { bvid: id, cid, fnval: '80' });
    const result = await requestPlatform(playbackUrl, cookies, timeout, headers);
    if (result.outcome !== 'success') return result;
    const playback = record(record(result.data).data);
    const audio = record(playback.dash).audio;
    return (Array.isArray(audio) && audio.length || Array.isArray(playback.durl) && playback.durl.length)
      ? result : { ...result, outcome: 'upstream' };
  }
  if (platform === 'kg') {
    if (action === '/song/search') return callKg('/search', { ...input, keywords: id, type: 'song' }, cookies, timeout);
    if (action === '/song/url') {
      const quality = typeof input.quality === 'string' ? input.quality : 'auto';
      const hash = typeof input.hash === 'string' ? input.hash : id;
      return callKg('/song/url', { ...input, hash, quality: quality === 'auto' ? undefined : quality }, cookies, timeout);
    }
    if (typeof input.accesskey === 'string') return callKg('/lyric', { ...input, id }, cookies, timeout);
    const search = await callKg('/search/lyric', { ...input, hash: id }, cookies, timeout);
    if (search.outcome !== 'success') return search;
    const candidates = record(search.data).candidates;
    if (!Array.isArray(candidates) || !candidates.length) return search;
    const first = record(candidates[0]);
    return callKg('/lyric', { ...input, id: first.id, accesskey: first.accesskey }, cookies, timeout);
  }

  const quality = typeof input.quality === 'string' ? input.quality : 'auto';
  let url: URL;
  if (platform === 'wy') {
    if (action === '/song/search') {
      url = makeUrl('https://music.163.com/api/cloudsearch/pc', { s: id, type: '1', limit: '10', offset: '0' });
    } else {
      if (!/^\d+$/.test(id)) throw new ApiError(400, 'input', 'Invalid id');
      if (action === '/song/lyric') {
        url = makeUrl('https://music.163.com/api/song/lyric', { id, lv: '-1', tv: '-1', rv: '-1', yv: '-1' });
      } else {
        const level = Object.hasOwn(wyQuality, quality) ? wyQuality[quality] : undefined;
        if (!level) throw new ApiError(400, 'input', 'Unsupported quality');
        url = makeUrl('https://music.163.com/api/song/enhance/player/url/v1', { ids: '[' + id + ']', level, encodeType: 'flac' });
      }
    }
  } else if (action === '/song/search') {
    url = makeUrl('https://search.kuwo.cn/r.s', {
      all: id, ft: 'music', itemset: 'web_2013', client: 'kt', pn: '0', rn: '10', rformat: 'json', encoding: 'utf8',
    });
  } else {
    const rid = id.replace(/^MUSIC_/, '');
    if (!/^\d+$/.test(rid)) throw new ApiError(400, 'input', 'Invalid id');
    if (action === '/song/url' && quality !== 'auto') throw new ApiError(400, 'input', 'Explicit quality is unavailable');
    url = action === '/song/url'
      ? makeUrl('https://www.kuwo.cn/api/v1/www/music/playUrl', { mid: rid, type: 'music', httpsStatus: '1' })
      : makeUrl('https://m.kuwo.cn/newh5/singles/songinfoandlrc', { musicId: rid, httpsStatus: '1' });
  }
  const result = await requestPlatform(url, cookies, timeout);
  if (platform === 'wy' && action === '/song/url' && quality !== 'auto' && result.outcome === 'success') {
    const items = record(result.data).data;
    const playback = Array.isArray(items) ? record(items[0]) : {};
    if (!playback.url || (typeof playback.level === 'string' && playback.level !== wyQuality[quality])) {
      return { ...result, outcome: 'upstream' };
    }
  }
  return result;
}

async function callSoda(action: MusicAction, input: Inputs, cookies: Cookies, timeout: number): Promise<Result> {
  const headers = { Referer: 'https://www.qishui.com/' };
  if (action === '/song/search' || action === '/playlist/search') {
    const kind = action === '/song/search' ? 'track' : 'playlist';
    const id = required(input, 'keyword');
    const offset = paginationSize(input.offset, 0, 10000, true);
    const limit = paginationSize(input.limit, 20, 100);
    const target = makeUrl('https://api.qishui.com/luna/pc/search/' + kind, {
      q: id, cursor: String(offset), count: String(limit), search_id: randomUUID(),
      search_method: 'input', debug_params: '', from_search_id: '', search_scene: '',
      aid: '386088', device_platform: 'web', channel: 'pc_web',
    });
    const web = () => requestPlatform(target, cookies, timeout, headers);
    if (action === '/song/search') return searchSodaTrack(id, offset, limit, cookies, timeout, web, requestPlatform);
    const result = await web();
    if (result.outcome !== 'success' || Array.isArray(record(result.data).result_groups)) return result;
    if (result.data === null || (typeof result.data === 'string' && !result.data.trim())) {
      throw new ApiError(502, 'upstream', 'Soda playlist search returned an empty response');
    }
    return { ...result, outcome: 'upstream' };
  }
  if (action === '/song/detail' || action === '/song/lyric') {
    const id = required(input, 'id');
    if (!/^\d+$/.test(id)) throw new ApiError(400, 'input', 'Invalid Soda track ID');
    const url = makeUrl('https://beta-luna.douyin.com/luna/h5/seo_track', {
      track_id: id, device_platform: 'web',
    });
    const result = await requestPlatform(url, {}, timeout, headers);
    if (result.outcome !== 'success' || record(record(result.data).seo_track).track) return result;
    return { ...result, outcome: 'upstream' };
  }
  throw new ApiError(404, 'input', 'Platform action unavailable');
}

async function callApple(action: MusicAction, input: Inputs, timeout: number): Promise<Result> {
  const country = input.country ?? 'US';
  if (typeof country !== 'string' || !/^[a-z]{2}$/i.test(country)) {
    throw new ApiError(400, 'input', 'Invalid Apple country code');
  }
  const headers = { Referer: 'https://music.apple.com/' };
  if (action === '/song/search') {
    const term = required(input, 'keyword');
    const limit = paginationSize(input.limit, 20, 100);
    const url = makeUrl('https://itunes.apple.com/search', {
      term, country: country.toUpperCase(), media: 'music', entity: 'song', limit: String(limit),
    });
    return appleResult(await requestPlatform(url, {}, timeout, headers));
  }
  if (action === '/song/detail' || action === '/song/url') {
    const id = required(input, 'id');
    if (!/^\d+$/.test(id)) throw new ApiError(400, 'input', 'Invalid Apple track ID');
    if (action === '/song/url') requireAutoQuality(input);
    const url = makeUrl('https://itunes.apple.com/lookup', { id, country: country.toUpperCase(), entity: 'song' });
    return appleResult(await requestPlatform(url, {}, timeout, headers), action === '/song/url' ? 'preview' : 'detail');
  }
  throw new ApiError(404, 'input', 'Platform action unavailable');
}

function appleResult(result: Result, mode: 'search' | 'detail' | 'preview' = 'search'): Result {
  if (result.outcome !== 'success') return result;
  const results = record(result.data).results;
  if (!Array.isArray(results)) return { ...result, outcome: 'upstream' };
  if (mode === 'search') return result;
  if (results.some((item) => mode === 'detail' || typeof record(item).previewUrl === 'string' && record(item).previewUrl)) {
    return result;
  }
  return { ...result, outcome: 'upstream' };
}

function requireAutoQuality(input: Inputs): void {
  if (input.quality !== undefined && input.quality !== 'auto') {
    throw new ApiError(400, 'input', 'Explicit quality is unavailable');
  }
}

async function browsePlatform(platform: Platform, action: MusicAction, input: Inputs,
  cookies: Cookies, timeout: number): Promise<Result> {
  const limit = paginationSize(input.limit, 20, 100);
  const offset = paginationSize(input.offset, 0, 10000, true);
  const page = Math.floor(offset / limit) + 1;
  if (platform === 'jamendo' && action === '/playlist/search') {
    const target = jamendoRequest('/api/search', {
      query: required(input, 'keyword'), type: 'playlist', limit: String(limit), identities: 'www',
    });
    if (offset) throw new ApiError(400, 'input', 'This endpoint only supports offset 0');
    return requestPlatform(makeUrl(target.endpoint, target.query), cookies, timeout, target.headers);
  }
  if (platform === 'kg') {
    const params = { ...input, pagesize: limit, page };
    if (action === '/playlist/search') {
      return callKg('/search', { ...params, type: 'special', keywords: required(input, 'keyword') }, cookies, timeout);
    }
    if (action === '/playlist/tracks') {
      return callKg('/playlist/track/all', { ...params, id: required(input, 'id'), offset }, cookies, timeout);
    }
    if (action === '/playlist/recommended') return callKg('/top/playlist', params, cookies, timeout);
    if (action === '/ranking/list') return callKg('/rank/list', {}, cookies, timeout);
    if (action === '/ranking/tracks') return callKg('/rank/audio', { ...params, rankid: required(input, 'id') }, cookies, timeout);
  }
  if (platform === 'wy') {
    const endpoints: Partial<Record<MusicAction, string>> = {
      '/playlist/search': 'https://music.163.com/api/cloudsearch/pc',
      '/playlist/tracks': 'https://music.163.com/api/v3/playlist/detail',
      '/playlist/recommended': 'https://music.163.com/api/personalized/playlist',
      '/ranking/list': 'https://music.163.com/api/toplist/detail',
      '/ranking/tracks': 'https://music.163.com/api/v3/playlist/detail',
    };
    const endpoint = endpoints[action];
    if (endpoint) {
      const query: Record<string, string> = { offset: String(offset), limit: String(limit) };
      if (action === '/playlist/search') Object.assign(query, { s: required(input, 'keyword'), type: '1000' });
      if (action === '/playlist/tracks' || action === '/ranking/tracks') Object.assign(query, { id: required(input, 'id'), n: String(offset + limit) });
      return requestPlatform(makeUrl(endpoint, query), cookies, timeout);
    }
  }
  if (platform === 'kw') {
    if (action === '/ranking/list') {
      return requestPlatform(new URL('https://www.kuwo.cn/rankList'), cookies, timeout);
    }
    if (action === '/ranking/tracks') {
      return requestPlatform(makeUrl('https://kbangserver.kuwo.cn/ksong.s', {
        from: 'pc', fmt: 'json', pn: String(page - 1), rn: String(limit), type: 'bang',
        data: 'content', id: required(input, 'id'), show_copyright_off: '1', pcmp4: '1',
      }), cookies, timeout);
    }
  }
  throw new ApiError(404, 'input', 'Platform action unavailable');
}

function paginationSize(value: unknown, fallback: number, max: number, allowZero = false): number {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new ApiError(400, 'input', 'Invalid pagination');
  const number = Number(value);
  if (number < (allowZero ? 0 : 1) || number > max) throw new ApiError(400, 'input', 'Invalid pagination');
  return number;
}

function makeUrl(base: string, query: Record<string, string>): URL {
  const url = new URL(base);
  url.search = new URLSearchParams(query).toString();
  return url;
}

async function requestPlatform(url: URL, cookies: Cookies, timeout: number, headers: Record<string, string> = {}): Promise<Result> {
  if (url.protocol !== 'https:' && Object.keys(cookies).length) {
    throw new ApiError(400, 'input', 'This public endpoint cannot accept a Cookie');
  }
  try {
    const host = url.hostname.endsWith('.kuwo.cn') ? 'https://www.kuwo.cn/' : 'https://music.163.com/';
    const cookie = Object.entries(cookies).map(([name, value]) => name + '=' + value).join('; ');
    const response = await fetch(url, {
      headers: { Accept: 'application/json, text/plain', Referer: host, 'User-Agent': 'Mozilla/5.0', ...headers, ...(cookie ? { Cookie: cookie } : {}) },
      redirect: 'manual',
      signal: AbortSignal.timeout(timeout),
    });
    const raw = await response.text();
    let data: unknown = raw || null;
    try { data = JSON.parse(raw); } catch { /* Preserve text responses. */ }
    const fields = record(data);
    const failed = !response.ok || fields.success === false ||
      failedCode(fields.code, true) || failedCode(fields.error_code, false) || failedCode(fields.status_code, false);
    return upstreamResult(response.status, data, failed);
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') throw new ApiError(504, 'timeout', 'Upstream request timed out');
    throw new ApiError(502, 'upstream', 'Platform request failed');
  }
}

function failedCode(value: unknown, allowHttpOk: boolean): boolean {
  if (typeof value !== 'number' && (typeof value !== 'string' || !/^-?\d+$/.test(value))) return false;
  const code = Number(value);
  return code !== 0 && !(allowHttpOk && code === 200);
}
