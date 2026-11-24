# 云搜索（WY JS）

`GET /api/v1/proxy/wy/cloudsearch`

允许原生 query 参数：keywords、limit、offset、type。ID 使用原生返回值，limit 1–200，offset 0–100000。 keywords 必填。type=1 单曲、10 专辑、100 歌手、1000 歌单、1002 用户、1004 MV、1006 歌词、1009 电台、1014 视频、1018 综合（具体支持以上游为准）。

读取平台 wy、适配器 wy 的专属托管凭据，不回退 Go 或平台默认配置；不接受请求参数 Cookie。

### 请求示例

```http
GET /api/v1/proxy/wy/cloudsearch?keywords=晴天&type=1
```

### 响应

NeteaseCloudMusicApi 4.34.1 原生 JSON 整体作为 data，保留原生 code 及业务字段。外层 success 表示 HTTP 成功；业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。不返回上游 Set-Cookie。实际可用性取决于网络、账号权限和上游。仅处理授权内容。
