# 酷狗播放地址新版（代理）

`GET /api/v1/proxy/kg/song/url/new`

传 `hash`，可选 `album_audio_id`。使用搜索结果中的标识。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/song/url/new?hash=
```
