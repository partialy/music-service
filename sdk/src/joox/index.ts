import { createGoSource, type SourceSearchOptions } from '../go-source';
import type { MusicServiceTransport } from '../transport';

const qualities = ['lossless', 'high', 'higher', 'standard', 'low'] as const;
export type JooxQuality = typeof qualities[number] | 'auto';

export interface JooxLocale {
  /** 两位地区代码，服务端默认 sg。 */
  country?: string;
  /** 语言代码，例如 zh_cn，服务端默认 zh_cn。 */
  lang?: string;
}

export type JooxSearchOptions = SourceSearchOptions & JooxLocale;

export function createJoox(http: MusicServiceTransport) {
  return createGoSource(http, {
    source: 'joox', qualities, playbackKeys: [], extraKeys: ['songid'], urlParamKey: 'songid',
    searchParams: ({ country, lang }: JooxLocale) => ({ country, lang }),
  });
}
