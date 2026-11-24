# 本人收藏歌单曲目（KG Lite 概念版）

`GET /api/v1/kg-lite/playlist/track/all/new`

允许原生 query 参数：listid、page、pagesize。ID/hash 等必须取自真实上游响应，分页从 1 开始，pagesize 最大 200。

使用 X-Music-Credential 请求头提供调用者自己的授权 Cookie（按需）；不从 URL 传递凭据。 此接口必须提供本人凭据，不开放托管代理及匿名在线试调。

### 请求示例

```http
GET /api/v1/kg-lite/playlist/track/all/new?listid=替换本人歌单ID&page=1
```

### 响应

原版 KuGouMusicApi JSON 整体作为 data，不对 status/error_code 或业务字段做转换。外层 success 表示 HTTP 请求成功，业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。不返回上游 Set-Cookie。

[原版接口说明](https://github.com/MakcRe/KuGouMusicApi/blob/786fe07514b99158d19b24f7f5cea11977a1db67/docs/README.md)。实际可用性受上游、账号权益及网络影响。

独立概念版服务（platform=lite），原生参数与普通酷狗一致，实际能力以上游概念版为准。
