# 酷狗搜索

`GET /api/v1/kg/search`

`keywords` 或 `keyword` 为关键词。`type` 可选 `song/special/lyric/album/author/mv`。`page` 默认 1，`pagesize` 按搜索类别默认 20 或 30。

### 示例

```http
GET /api/v1/kg/search?keywords=晴天&type=song
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
