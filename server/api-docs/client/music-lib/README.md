# Go 原生业务模型及接口约定

此文件是开发参考，不注册为可试调接口。能力列表以 GET /api/v1/lib/platform/list 返回为准；全部音源均使用上游 Go New(config) 及原生 provider 方法，不复刻底层 HTTP。

## 数据模型
- Song: id/name/artist/album/album_id/duration（秒）/size（字节 int64）/bitrate（kbps）/source/url/ext/cover/link；可选 extra（字符串映射）、is_invalid、is_vip。
- Playlist: id/name/cover/track_count/play_count/creator/description/source/link，extra 可选。专辑亦返回 Playlist。
- TopList: id/name/cover/description/update_frequency/track_count/play_count/source/link，extra 可选。
- PlaylistCategory: 原生 model.PlaylistCategory。
- AudioQualityOption: value/label/format，可选 bitrate/vip。先查实际账号可用档位，不保证所有平台拥有同档位。
- ParsePlaylist/ParseAlbum 返回 {playlist,songs}/{album,songs}，字段内保持 Go 原始结构；播放地址和歌词直接为字符串。
- Node 仅套一层 data；原生 JSON 数字文本保留，前端使用普通 JSON.parse 仍可能遇到 JS 大整数精度限制。
- 平台字段 wy/kg/kw 是输入兼容标识；source 使用上游原始值。所有 ID 字符串；不要自行拼装 extra。
- 接口错误使用 HTTP 状态与 {code:-1,msg,data:null,success:false}。503 不等于空结果。
- 个人歌单/VIP 仅直连调用者授权凭据；托管代理保留已开放的路由。调用者 X-Music-Credential 或 Cookie 优先，否则按请求 platform 读取 lib-音源的独立配置。禁止将凭据写入 URL。扫码专用管理令牌，成功只保存凭据不返回。
- 汽水扫码实验不开放，Apple/Spotify 遵循试听限制。受保护的密钥/文件解密、任意文件路径及网络请求不暴露为公共 API。

## Cookie 响应

直连 /api/v1/lib/ 请求会要求 Go 收集该次调用的上游 Set-Cookie，原有 /invoke 协议和 JSON data 不变。Go SDK 默认 HTTP Transport 的同平台域名响应由独立调用进程收集，受现有并发及超时限制；不是全局监听，不会跨请求混合。每条最大 4 KiB、总量 8 KiB、最多 32 条。Spotify 自建 Transport 的响应头目前无法捕获，其他自建 Transport 也不保证覆盖；不存在 Set-Cookie 时不生成虚构 Cookie。

Node 将 Go 返回的多条 Set-Cookie 透传（包含业务失败的实际响应），移除 Domain 并映射 Path 至 /api/v1/lib/，保留其他合法属性。由于 lib 音源通过 platform 参数区分，浏览器 Cookie Path 无法按 query 隔离不同音源；调用者应按音源维护自己的 Cookie jar，或使用 X-Music-Credential 显式指定。所有 /api/v1/proxy/ 路径均不返回 Set-Cookie，不自动更新服务端托管账号。
