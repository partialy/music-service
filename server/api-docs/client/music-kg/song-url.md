# 酷狗播放地址

`GET /api/v1/kg/song/url`

传 `hash`，可选 `album_audio_id`、`album_id`、`quality`。建议先通过搜索取得 hash。

### 示例

```http
GET /api/v1/kg/song/url?hash=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
