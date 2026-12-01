# music-service TypeScript SDK

音源按模块提供，目前接入 `kuwo`、`soda`、`migu`、`qq`、`qianqian`、`fivesing`、`bilibili`、`jamendo`、`joox`、`apple`、`spotify`。SDK 复用 `mix-api-cookie/src/SDK` 的网关 v2 签名和响应解密，调用方提供已有的网关配置。

在 `sdk` 目录执行 `npm ci` 和 `npm pack`。将生成的 `.tgz` 安装到消费项目后，在 yixi 的 Electron 主进程中初始化。

```ts
import { createMusicService } from '@partialy/music-service-sdk';

const { kuwo } = createMusicService({
  baseURL: gatewayServiceUrl,
  signKey: gatewaySignKey,
  signAs: gatewaySignAs,
});

const songs = await kuwo.search({ keyword: '晴天', page: 1, limit: 10 });
const albums = await kuwo.search({ keyword: '晴天', type: 'album' });
const playlists = await kuwo.search({ keyword: '晴天', type: 'playlist' });
const qualities = await kuwo.listQualities();
const first = songs[0];
if (first) {
  const url = await kuwo.getUrl(first.urlParam, 'standard');
}
```

`baseURL` 可以包含网关的服务路径前缀。网关签名密钥从 Electron 主进程配置读取。

- `kuwo.search({ keyword, type, page, limit })` 默认搜索歌曲，`type` 也可选 `album` 或 `playlist`。页码从 1 开始，默认第 1 页、每页 10 条。分页需要升级服务端 Go 引擎。歌曲结果兼容 yixi 的 `Song[]`，`duration` 单位为毫秒。
- `kuwo.listQualities()` 返回该音源的音质目录。`kuwo.getUrl(urlParam, quality?)` 返回 HTTP(S) 地址，省略音质使用默认地址，也可传 `auto`、`standard`、`high`、`lossless`、`hires` 或类型中列出的别名。yixi 的 `exhigh` 对应 `high`。指定档位按歌曲和上游权限确定，失败会保留接口错误。
- 原始联调响应保存在仓库 `docs/data/`，该目录由 Git 忽略规则管理。

`soda`、`migu`、`qq` 使用相同的 `search({ keyword, type, page, limit })`、`listQualities()` 与 `getUrl(song, quality?)`。分页由服务端兜底为 `1 / 10`。咪咕会按请求范围拼接上游固定窗口。汽水专用歌曲搜索异常时，从综合搜索的歌曲分区取结果并分页，结果范围受综合搜索返回的内容限制。

取链接优先传搜索结果的 `playback`，它包含该源需要的字段。也可以传原生 ID，咪咕应优先保留 `playback` 里的专辑和版权信息。汽水地址可能含 `#auth`，返回值保留该片段。QQ 歌曲结构兼容当前 yixi 的 `Song`，使用咪咕和汽水时需在调用侧接入这两个 `source`。

```ts
const { migu } = createMusicService(config);
const [song] = await migu.search({ keyword: '周杰伦', page: 2, limit: 5 });
if (song) {
  const url = await migu.getUrl(song.playback, 'standard');
}
```

## 千千、5sing 和哔哩哔哩

`qianqian` 支持歌曲、专辑，歌单搜索因上游返回 `23001` 暂未开放。`fivesing` 和 `bilibili` 支持歌曲和歌单。三者默认第 1 页、每页 10 条。5sing 上游的歌曲页固定 10 条，歌单页固定 15 条，由服务端按前端范围拼接。5sing 取链保留 `songid` 和 `songtype`，B 站保留 `bvid` 和 `cid`，两者都可直接传搜索结果的 `playback`。

## Jamendo 和 JOOX

两源支持 `search({ keyword, type, page, limit })`、`getUrl(song.playback, quality?)` 和 `listQualities()`，默认第 1 页、每页 10 条。

- Jamendo 将分页映射为上游 `offset` 和 `limit`。歌曲和专辑可用。歌单搜索沿用实验接口，联调关键词均返回空数组。
- JOOX 的搜索接口返回数量有限的混合结果，服务端先按歌曲、专辑或歌单筛选，再分页。可选 `country` 和 `lang`，服务端默认 `sg` 和 `zh_cn`。实际返回的内容和语言由上游决定。

## Apple Music 和 Spotify

两源支持歌曲、专辑和歌单搜索。`page`、`limit` 默认是 1 和 10。Apple Music 每页最多请求 25 条，沿用 Go 凭据配置的 storefront，默认 `us`。Spotify 每页最多请求 10 条，偏移量最多 1000。Spotify 官方 API 按凭据的市场配置搜索，匿名搜索使用上游给出的地区和目录。

播放只提供试听。音质目录枚举 `preview`，`getUrl` 也接受 `auto` 或省略音质。优先传搜索结果的 `playback`，它会保留上游带回的试听地址。单曲有没有试听由上游决定，取不到时 SDK 保留接口错误。网易和酷狗继续使用现有稳定源。


## QQ ????

await music.qq.getLyrics(songId) ?? QqStructuredLyrics?format?original?romanization?translation???? Go Engine ? Node???????????
