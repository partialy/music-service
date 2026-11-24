# 酷狗歌单曲目（代理）

`GET /api/v1/proxy/kg/playlist/track/all`

传 `id`（全局歌单 ID），可选 `page`、`pagesize`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/playlist/track/all?id=
```
