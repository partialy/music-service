# 歌词（代理）

`GET /api/v1/proxy/lib/song/lyric`

支持 `wy/kg/kw/soda`。必填 `platform`、`id`，格式同播放地址。酷狗 `id` 可用歌曲 hash，也可传歌词候选 ID 和 `accesskey` 直接下载。网易云逐字、翻译或罗马音以原回包字段为准。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/song/lyric?platform=wy&id=347230
```

汽水使用 `platform=soda` 和数字曲目 ID，保留原始 `lyric` 或 `seo_track.lyric` 字段。

```http
GET /api/v1/proxy/lib/song/lyric?platform=soda&id=7304719759323564095
```
