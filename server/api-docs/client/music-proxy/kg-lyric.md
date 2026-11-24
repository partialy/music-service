# 下载酷狗歌词（代理）

`GET /api/v1/proxy/kg/lyric`

传 `id`、`accesskey`。可选 `fmt`（默认 `krc`）、`decode`。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/kg/lyric?id=&accesskey=
```
