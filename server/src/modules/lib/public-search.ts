import { createHash } from 'node:crypto';

export interface SearchTarget {
  endpoint: string;
  query: Record<string, string>;
  headers: Record<string, string>;
}
export function publicSearch(platform: string, keyword: string): SearchTarget | undefined {
  switch (platform) {
    case 'qq': return {
      endpoint: 'https://c.y.qq.com/soso/fcgi-bin/search_for_qq_cp',
      query: { w: keyword, format: 'json', p: '1', n: '10' },
      headers: { Referer: 'https://y.qq.com/' },
    };
    case 'migu': return {
      endpoint: 'https://pd.musicapp.migu.cn/MIGUM2.0/v1.0/content/search_all.do',
      query: { ua: 'Android_migu', version: '5.0.1', text: keyword, pageNo: '1', pageSize: '10',
        searchSwitch: JSON.stringify({ song: 1, album: 0, singer: 0, tagSong: 0, mvSong: 0, songlist: 0, bestShow: 1 }) },
      headers: { Referer: 'https://music.migu.cn/' },
    };
    case 'fivesing': return {
      endpoint: 'http://search.5sing.kugou.com/home/json',
      query: { keyword, sort: '1', page: '1', filter: '0', type: '0' },
      headers: { Referer: 'https://5sing.kugou.com/' },
    };
    case 'joox': return {
      endpoint: 'https://cache.api.joox.com/openjoox/v3/search',
      query: { country: 'sg', lang: 'zh_cn', keyword },
      headers: { Referer: 'https://www.joox.com/' },
    };
    case 'bilibili': return {
      endpoint: 'https://api.bilibili.com/x/web-interface/search/type',
      query: { search_type: 'video', keyword, page: '1', page_size: '20' },
      headers: { Referer: 'https://www.bilibili.com/' },
    };
    case 'jamendo': return jamendoRequest('/api/search', { query: keyword, type: 'track', limit: '20', identities: 'www' });
    default: return undefined;
  }
}

export function jamendoRequest(path: '/api/search' | '/api/tracks', query: Record<string, string>): SearchTarget {
  const nonce = String(Math.random());
  const digest = createHash('sha1').update(path + nonce).digest('hex');
  return {
    endpoint: 'https://www.jamendo.com' + path,
    query,
    headers: { Referer: 'https://www.jamendo.com/search', 'x-jam-call': '$' + digest + '*' + nonce + '~',
      'x-jam-version': '4gvfvv', 'x-requested-with': 'XMLHttpRequest' },
  };
}
