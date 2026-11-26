# 歌单搜索

`GET /api/v1/proxy/lib/playlist/search`

platform 可选 wy/kg/kw/qq/migu/soda/fivesing/jamendo/joox/bilibili/apple/spotify，也接受 netease/kugou/kuwo。先用 platform/list 确认能力。 `keyword` 必填。酷我、汽水、咪咕、QQ 音乐、5sing、哔哩哔哩支持 `page` 和 `limit`，默认第 1 页、每页 10 条，范围分别为 1–10000 和 1–200。Jamendo 支持上游分页。JOOX 在当前候选集内分页，搜索可选 country 和 lang，默认 sg 和 zh_cn。Apple Music 和 Spotify 同样支持 page 和 limit，默认第 1 页、每页 10 条。Apple Music 每页最多 25 条，Spotify 每页最多 10 条且偏移量不超过 1000。其他音源沿用原生搜索。千千歌单搜索暂未开放，Jamendo 歌单搜索为实验能力。

调用者 X-Music-Credential 或 Cookie 优先，否则读取对应 lib-音源的独立托管凭据；无配置返回 503。proxy 不返回 Set-Cookie。

### 请求示例

```http
GET /api/v1/proxy/lib/playlist/search?platform=wy&keyword=晴天
```

### 响应

统一外层 { code, msg, data, success }，成功 code=0。data 类型：Playlist[]，保留原生 Go JSON，空结果遵循原生返回。

HTTP 400 参数错误、501 不支持、502 上游错误、503 引擎/凭据不可用或繁忙、504 超时。音频仅在授权范围使用，Apple/Spotify 试听限制不变。网络可用性以实际运行结果为准。
