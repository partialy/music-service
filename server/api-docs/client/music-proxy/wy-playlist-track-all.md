# 歌单曲目（WY JS）

`GET /api/v1/proxy/wy/playlist/track/all`

允许原生 query 参数：id、limit、offset、s。ID 使用原生返回值，limit 1–200，offset 0–100000。 网关默认 limit=100，避免单次过大。

读取平台 wy、适配器 wy 的专属托管凭据，不回退 Go 或平台默认配置；不接受请求参数 Cookie。

### 请求示例

```http
GET /api/v1/proxy/wy/playlist/track/all?id=3778678&limit=20
```

### 响应

NeteaseCloudMusicApi 4.34.1 原生 JSON 整体作为 data，保留原生 code 及业务字段。外层 success 表示 HTTP 成功；业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。不返回上游 Set-Cookie。实际可用性取决于网络、账号权限和上游。仅处理授权内容。
