# 默认搜索词

`GET /api/v1/kg/search/default`

返回上游默认推荐。

### 示例

```http
GET /api/v1/kg/search/default
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
