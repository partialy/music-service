# 酷狗专辑详情

`GET /api/v1/kg/album/detail`

传 `id`（专辑 ID）。

### 示例

```http
GET /api/v1/kg/album/detail?id=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
