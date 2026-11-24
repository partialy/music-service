# 搜索歌单

`GET /api/v1/lib/playlist/search`

支持 `wy/kg/jamendo`。必填 `platform`、`keyword`，可选 `offset`、`limit`。

分页默认 `offset=0`、`limit=20`，上限 `limit=100`。实际分页粒度以平台接口为准。

### 示例

```http
GET /api/v1/lib/playlist/search?platform=wy&keyword=华语
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。

Jamendo 支持歌单搜索。使用 `platform=jamendo` 和 `keyword`，可指定 `limit`；当前只支持 `offset=0`。

```http
GET /api/v1/lib/playlist/search?platform=jamendo&keyword=jazz
```
