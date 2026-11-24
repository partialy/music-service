# 歌单曲目

`GET /api/v1/lib/playlist/tracks`

支持 `wy/kg`。必填 `platform`、`id`（歌单 ID），可选 `offset`、`limit`。酷狗使用全局歌单 ID。

分页默认 `offset=0`、`limit=20`，上限 `limit=100`。实际分页粒度以平台接口为准。

### 示例

```http
GET /api/v1/lib/playlist/tracks?platform=wy&id=3778678&limit=20
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
