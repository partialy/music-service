# 搜索歌单

`GET /api/v1/lib/playlist/search`

支持 `wy/kg`。必填 `platform`、`keyword`，可选 `offset`、`limit`。

分页默认 `offset=0`、`limit=20`，上限 `limit=100`。实际分页粒度以平台接口为准。

### 示例

```http
GET /api/v1/lib/playlist/search?platform=wy&keyword=华语
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
