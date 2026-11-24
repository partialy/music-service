# 播放地址

`GET /api/v1/lib/song/url`

支持 `wy/kg/kw`。必填 `platform`、`id`。网易云传数字 ID，酷我传数字 ID 或 `MUSIC_` 前缀，酷狗传 hash。可选 `quality`，默认 `auto`。酷狗可提供 `hash` 和 `album_audio_id`，酷我仅接受 `auto`。

### 示例

```http
GET /api/v1/lib/song/url?platform=wy&id=347230
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
