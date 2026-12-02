# QQ 结构化歌词（托管代理）

`POST /api/v1/proxy/lib/song/lyric/qq`

仅支持 `platform=qq`。JSON body 中 `song` 必须使用原生搜索/解析结果完整对象，保留 `extra`、`link`、`source`。

调用者 `X-Music-Credential` 或 `Cookie` 优先，否则读取 `lib-qq` 独立托管凭据；无配置返回 503。proxy 不返回 `Set-Cookie`。

### 请求示例

```http
POST /api/v1/proxy/lib/song/lyric/qq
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
