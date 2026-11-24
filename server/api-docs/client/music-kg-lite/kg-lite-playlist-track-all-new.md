# 本人收藏歌单曲目（KG Lite 概念版）

`GET /api/v1/kg-lite/playlist/track/all/new`

常用原生 query 参数：listid、page、pagesize。ID/hash 等必须取自真实上游响应，分页参数以原版为准。

使用 Cookie 或 X-Music-Credential 提供本人授权凭据；原生 query/body 参数照常转发。 此接口必须提供本人凭据，不注入服务端托管凭据，匿名在线试调仍关闭。

### 请求示例

```http
GET /api/v1/kg-lite/playlist/track/all/new?listid=替换本人歌单ID&page=1
```

### 响应

原版 KuGouMusicApi JSON 整体作为 data，不对 status/error_code 或业务字段做转换。外层 success 表示 HTTP 请求成功，业务状态以 data 为准。HTTP 400 参数错误，502 上游/不安全响应，503 服务或凭据不可用，504 超时。保留原生 HTTP 状态；调用者/匿名模式透传多条 Set-Cookie（作用域映射），使用服务端托管凭据时不返回 Set-Cookie。

[原版接口说明](https://github.com/MakcRe/KuGouMusicApi/blob/786fe07514b99158d19b24f7f5cea11977a1db67/docs/README.md)。实际可用性受上游、账号权益及网络影响。

独立概念版服务（platform=lite），原生参数与普通酷狗一致，实际能力以上游概念版为准。

通用原生转发规则见 [JS 代理约定](../music-js/README.md)。本页为常用示例，不代表完整参数或方法限制。
