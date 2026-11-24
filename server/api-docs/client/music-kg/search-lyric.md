# 查找酷狗歌词

`GET /api/v1/kg/search/lyric`

传歌曲 `hash`，可附加 `keywords`、`duration`、`album_audio_id`。从候选中读取 `id` 与 `accesskey`。

### 示例

```http
GET /api/v1/kg/search/lyric?hash=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
