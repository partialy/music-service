# 酷狗榜单曲目

`GET /api/v1/kg/rank/audio`

传 `rankid`，可选 `page`、`pagesize`、`rank_cid`。

### 示例

```http
GET /api/v1/kg/rank/audio?rankid=8888
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
