# 酷狗歌单曲目

`GET /api/v1/kg/playlist/track/all`

传 `id`（全局歌单 ID），可选 `page`、`pagesize`。

### 示例

```http
GET /api/v1/kg/playlist/track/all?id=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
