# 酷狗专辑详情（代理）

`GET /api/v1/proxy/kg/album/detail`

传 `id`（专辑 ID）。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/album/detail?id=
```
