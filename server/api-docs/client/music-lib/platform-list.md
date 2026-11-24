# 平台能力

`GET /api/v1/lib/platform/list`

无需参数。返回平台代码及可用的 `actions`。

### 示例

```http
GET /api/v1/lib/platform/list
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
