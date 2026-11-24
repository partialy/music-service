# 酷狗榜单曲目（代理）

`GET /api/v1/proxy/kg/rank/audio`

传 `rankid`，可选 `page`、`pagesize`、`rank_cid`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/rank/audio?rankid=8888
```
