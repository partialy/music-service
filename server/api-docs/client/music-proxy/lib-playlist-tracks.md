# 歌单曲目（代理）

`GET /api/v1/proxy/lib/playlist/tracks`

支持 `wy/kg`。必填 `platform`、`id`（歌单 ID），可选 `offset`、`limit`。酷狗使用全局歌单 ID。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/playlist/tracks?platform=wy&id=3778678&limit=20
```
