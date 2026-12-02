# QQ 结构化歌词

`POST /api/v1/lib/song/lyric/qq`

仅支持 `platform=qq`。JSON body 中 `song` 必须使用原生搜索/解析结果完整对象，保留 `extra`、`link`、`source`。

直连可用 `X-Music-Credential` 请求头提供调用者自己授权的原生配置；勿在 URL 或试调填写秘密。

### 请求示例

```http
POST /api/v1/lib/song/lyric/qq
Content-Type: application/json

{
  "platform": "qq",
  "song": {
    "id": "0039MnYb0qxYhV",
    "name": "晴天",
    "artist": "周杰伦",
    "album": "",
    "album_id": "",
    "duration": 0,
    "size": 0,
    "bitrate": 0,
    "source": "qq",
    "url": "",
    "ext": "",
    "cover": "",
    "link": ""
  }
}
```

### 响应

统一外层 `{ code, msg, data, success }`，成功 `code=0`。`data` 返回原生 QQ 结构化歌词对象（含原文、翻译、罗马音等字段）。
