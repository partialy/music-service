# 下载酷狗歌词

`GET /api/v1/kg/lyric`

传 `id`、`accesskey`。可选 `fmt`（默认 `krc`）、`decode`。

### 示例

```http
GET /api/v1/kg/lyric?id=&accesskey=
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
