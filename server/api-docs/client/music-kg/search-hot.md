# 热门搜索

`GET /api/v1/kg/search/hot`

按上游返回的字段读取热搜。

### 示例

```http
GET /api/v1/kg/search/hot
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
