# 歌单曲目（WY JS）

`GET /api/v1/wy/playlist/track/all`

允许原生 query 参数：id、limit、offset、s。ID 使用原生返回值，limit 1–200，offset 0–100000。 网关默认 limit=100，避免单次过大。

使用 X-Music-Credential 请求头提供调用者自己的授权 Cookie（按需）；不要在 URL 传递凭据。

### 请求示例

```http
GET /api/v1/wy/playlist/track/all?id=3778678&limit=20
```

### 响应

NeteaseCloudMusicApi 4.34.1 原生 JSON 整体作为 data，保留原生 code 及业务字段。外层 success 表示 HTTP 成功；业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。不返回上游 Set-Cookie。实际可用性取决于网络、账号权限和上游。仅处理授权内容。
