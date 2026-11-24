# 酷狗搜索（代理）

`GET /api/v1/proxy/kg/search`

`keywords` 或 `keyword` 为关键词。`type` 可选 `song/special/lyric/album/author/mv`。`page` 默认 1，`pagesize` 按搜索类别默认 20 或 30。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/search?keywords=晴天&type=song
```
