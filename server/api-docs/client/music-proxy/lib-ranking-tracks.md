# 榜单曲目（代理）

`GET /api/v1/proxy/lib/ranking/tracks`

支持 `wy/kg/kw`。必填 `platform`、`id`（榜单 ID），可选 `offset`、`limit`。先从榜单列表取得 ID。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/ranking/tracks?platform=kg&id=8888&limit=20
```

网易云（`wy`）支持榜单曲目。先从榜单列表获得数字 ID，按榜单歌单读取上游回包。

```http
GET /api/v1/proxy/lib/ranking/tracks?platform=wy&id=3778678&limit=3
```
