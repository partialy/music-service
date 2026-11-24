# 歌单链接解析

`GET /api/v1/proxy/lib/playlist/parse`

platform 可选 wy/kg/kw/qq/migu/qianqian/soda/fivesing/jamendo/joox/bilibili/apple/spotify，也接受 netease/kugou/kuwo。先用 platform/list 确认能力。 link 必填，仅平台允许的 HTTP(S) 链接。

调用者 X-Music-Credential 或 Cookie 优先，否则读取对应 lib-音源的独立托管凭据；无配置返回 503。proxy 不返回 Set-Cookie。

### 请求示例

```http
GET /api/v1/proxy/lib/playlist/parse?platform=wy&link=https%3A%2F%2Fmusic.163.com%2Fplaylist%3Fid%3D3778678
```

### 响应

统一外层 { code, msg, data, success }，成功 code=0。data 类型：{playlist,songs}，保留原生 Go JSON，空结果遵循原生返回。

HTTP 400 参数错误、501 不支持、502 上游错误、503 引擎/凭据不可用或繁忙、504 超时。音频仅在授权范围使用，Apple/Spotify 试听限制不变。网络可用性以实际运行结果为准。
