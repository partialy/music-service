# 播放地址（代理）

`GET /api/v1/proxy/lib/song/url`

支持 `wy/kg/kw`。必填 `platform`、`id`。网易云传数字 ID，酷我传数字 ID 或 `MUSIC_` 前缀，酷狗传 hash。可选 `quality`，默认 `auto`。酷狗可提供 `hash` 和 `album_audio_id`，酷我仅接受 `auto`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/song/url?platform=wy&id=347230
```
