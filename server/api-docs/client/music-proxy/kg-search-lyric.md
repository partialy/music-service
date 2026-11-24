# 查找酷狗歌词（代理）

`GET /api/v1/proxy/kg/search/lyric`

传歌曲 `hash`，可附加 `keywords`、`duration`、`album_audio_id`。从候选中读取 `id` 与 `accesskey`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/search/lyric?hash=
```
