# 播放地址（代理）

`GET /api/v1/proxy/lib/song/url`

支持 `wy/kg/kw/bilibili/jamendo/apple`。必填 `platform`、`id`。网易云传数字 ID，酷我传数字 ID 或 `MUSIC_` 前缀，酷狗传 hash。可选 `quality`，默认 `auto`。酷狗可提供 `hash` 和 `album_audio_id`，酷我仅接受 `auto`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/song/url?platform=wy&id=347230
```

Bilibili 传 BVID，可选 `cid` 指定分 P；省略则查询默认 CID。原回包内可读取 `data.dash.audio` 或 `data.durl`。Jamendo 传数字曲目 ID，原回包数组中的 `stream` 或 `download` 给出地址。两者仅支持 `quality=auto`。

```http
GET /api/v1/proxy/lib/song/url?platform=jamendo&id=902165
```

Apple 使用 `platform=apple`、数字 `trackId` 和可选 `country`，音质参数仅支持 `auto`。原始回包的 `results[].previewUrl` 是商店试听链接，具体使用遵循 Apple 的试听素材条款。没有试听时标记业务失败并保留原回包。

```http
GET /api/v1/proxy/lib/song/url?platform=apple&id=720000159&country=US
```
