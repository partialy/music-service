# 推荐歌单（代理）

`GET /api/v1/proxy/lib/playlist/recommended`

支持 `wy/kg`。必填 `platform`，可选 `offset`、`limit`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/playlist/recommended?platform=wy&limit=20
```
