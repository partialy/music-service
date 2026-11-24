# 酷狗榜单列表（代理）

`GET /api/v1/proxy/kg/rank/list`

返回原始榜单列表，从中取得榜单 ID。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/rank/list
```
