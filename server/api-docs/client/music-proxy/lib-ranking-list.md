# 榜单列表（代理）

`GET /api/v1/proxy/lib/ranking/list`

支持 `wy/kg/kw`。必填 `platform`。酷我可能返回 HTML 字符串，其余保留原始业务体。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/ranking/list?platform=wy
```
