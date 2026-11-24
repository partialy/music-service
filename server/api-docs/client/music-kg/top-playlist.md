# 酷狗推荐歌单

`GET /api/v1/kg/top/playlist`

可传 `page`、`pagesize`。

### 示例

```http
GET /api/v1/kg/top/playlist?page=1&pagesize=20
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
