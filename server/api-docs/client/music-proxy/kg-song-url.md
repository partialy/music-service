# 酷狗播放地址（代理）

`GET /api/v1/proxy/kg/song/url`

传 `hash`，可选 `album_audio_id`、`album_id`、`quality`。建议先通过搜索取得 hash。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/song/url?hash=
```
