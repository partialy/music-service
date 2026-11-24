# 榜单曲目

`GET /api/v1/lib/ranking/tracks`

支持 `wy/kg/kw`。必填 `platform`、`id`（榜单 ID），可选 `offset`、`limit`。先从榜单列表取得 ID。

分页默认 `offset=0`、`limit=20`，上限 `limit=100`。实际分页粒度以平台接口为准。

### 示例

```http
GET /api/v1/lib/ranking/tracks?platform=kg&id=8888&limit=20
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。

网易云（`wy`）支持榜单曲目。先从榜单列表获得数字 ID，按榜单歌单读取上游回包。

```http
GET /api/v1/lib/ranking/tracks?platform=wy&id=3778678&limit=3
```
