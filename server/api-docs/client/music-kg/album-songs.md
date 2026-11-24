# 酷狗专辑曲目

`GET /api/v1/kg/album/songs`

传 `id`（专辑 ID），可选 `page`、`pagesize`。

### 示例

```http
GET /api/v1/kg/album/songs?id=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
