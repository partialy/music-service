# 热门搜索（代理）

`GET /api/v1/proxy/kg/search/hot`

按上游返回的字段读取热搜。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/search/hot
```
