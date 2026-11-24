# 酷狗播放地址新版

`GET /api/v1/kg/song/url/new`

传 `hash`，可选 `album_audio_id`。使用搜索结果中的标识。

### 示例

```http
GET /api/v1/kg/song/url/new?hash=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
