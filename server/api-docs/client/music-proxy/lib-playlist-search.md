# 搜索歌单（代理）

`GET /api/v1/proxy/lib/playlist/search`

支持 `wy/kg/jamendo/soda`。必填 `platform`、`keyword`，可选 `offset`、`limit`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/playlist/search?platform=wy&keyword=华语
```

Jamendo 支持歌单搜索。使用 `platform=jamendo` 和 `keyword`，可指定 `limit`；当前只支持 `offset=0`。

```http
GET /api/v1/proxy/lib/playlist/search?platform=jamendo&keyword=jazz
```

汽水使用 `platform=soda` 和 `keyword`，可选 `offset`、`limit`。上游 Web 搜索缺少有效回包时标记业务失败。

```http
GET /api/v1/proxy/lib/playlist/search?platform=soda&keyword=晴天
```
