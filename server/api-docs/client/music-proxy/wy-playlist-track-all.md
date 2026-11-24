# 歌单曲目（WY JS）

`GET /api/v1/proxy/wy/playlist/track/all`

常用原生 query 参数：id、limit、offset、s。ID 使用原生返回值，分页参数以原版为准。 网关默认 limit=100，避免单次过大。

无调用者凭据时，对于已确认的只读查询读取平台 wy、适配器 wy 的专属托管凭据，不回退 Go 或平台默认配置；调用者 Cookie 优先；原生 query/body Cookie 也支持。

### 请求示例

```http
GET /api/v1/proxy/wy/playlist/track/all?id=3778678&limit=20
```

### 响应

NeteaseCloudMusicApi 4.34.1 原生 JSON 整体作为 data，保留原生 code 及业务字段。外层 success 表示 HTTP 成功；业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。保留原生 HTTP 状态；调用者/匿名模式透传多条 Set-Cookie（作用域映射），使用服务端托管凭据时不返回 Set-Cookie。实际可用性取决于网络、账号权限和上游。仅处理授权内容。

通用原生转发规则见 [JS 代理约定](../music-js/README.md)。本页为常用示例，不代表完整参数或方法限制。
