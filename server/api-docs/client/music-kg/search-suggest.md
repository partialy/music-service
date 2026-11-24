# 搜索联想

`GET /api/v1/kg/search/suggest`

传入 `keywords`。

### 示例

```http
GET /api/v1/kg/search/suggest?keywords=晴
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
