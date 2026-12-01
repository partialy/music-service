import { createApple } from './apple';
import { createBilibili } from './bilibili';
import { createFivesing } from './fivesing';
import { createJamendo } from './jamendo';
import { createJoox } from './joox';
import { createKuwo } from './kuwo';
import { createMigu } from './migu';
import { createQianqian } from './qianqian';
import { createQq } from './qq';
import { createSoda } from './soda';
import { createSpotify } from './spotify';
import { createTransport, type MusicServiceOptions } from './transport';

export type { MusicServiceOptions } from './transport';
export type { SourceCollection, SourcePlayback, SourceQualityOption, SourceSearchOptions, SourceSong } from './go-source';
export type { MiguQuality } from './migu';
export type { AppleQuality } from './apple';
export type { BilibiliQuality } from './bilibili';
export type { FivesingQuality } from './fivesing';
export type { JamendoQuality } from './jamendo';
export type { JooxLocale, JooxQuality, JooxSearchOptions } from './joox';
export type { QianqianQuality } from './qianqian';
export type { QqQuality, QqStructuredLyrics } from './qq';
export type { SodaQuality } from './soda';
export type { SpotifyQuality } from './spotify';
export type { KuwoAlbum, KuwoPlaylist, KuwoQuality, KuwoQualityOption, KuwoQualityValue, KuwoSearchOptions, KuwoSong } from './kuwo';

export function createMusicService(options: MusicServiceOptions) {
  const http = createTransport(options);
  const kuwo = createKuwo(http);
  return {
    kuwo,
    apple: createApple(http),
    bilibili: createBilibili(http),
    fivesing: createFivesing(http),
    jamendo: createJamendo(http),
    joox: createJoox(http),
    migu: createMigu(http),
    qianqian: createQianqian(http),
    qq: createQq(http),
    soda: createSoda(http),
    spotify: createSpotify(http),
    searchKuwo: (keyword: string) => kuwo.search({ keyword }),
    getKuwoUrl: kuwo.getUrl,
  };
}
