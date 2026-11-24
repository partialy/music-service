# 酷狗榜单列表

`GET /api/v1/kg/rank/list`

返回原始榜单列表，从中取得榜单 ID。

### 示例

```http
GET /api/v1/kg/rank/list
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
