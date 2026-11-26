# 可用音质

`GET /api/v1/proxy/lib/song/quality`

platform 可选 wy/kg/kw/qq/migu/qianqian/soda/fivesing/jamendo/joox/bilibili/apple/spotify，也接受 netease/kugou/kuwo。先用 platform/list 确认能力。 酷我、汽水、咪咕、QQ 音乐、千千、5sing、哔哩哔哩、Jamendo 和 JOOX 返回各自支持的音质目录。Apple Music 和 Spotify 的音质目录仅包含 preview。单首歌曲可用档位以指定音质的播放地址接口为准。

调用者 X-Music-Credential 或 Cookie 优先，否则读取对应 lib-音源的独立托管凭据；无配置返回 503。proxy 不返回 Set-Cookie。

### 请求示例

```http
GET /api/v1/proxy/lib/song/quality?platform=wy
```

### 响应

统一外层 { code, msg, data, success }，成功 code=0。data 类型：AudioQualityOption[]，保留原生 Go JSON，空结果遵循原生返回。

HTTP 400 参数错误、501 不支持、502 上游错误、503 引擎/凭据不可用或繁忙、504 超时。音频仅在授权范围使用，Apple/Spotify 试听限制不变。网络可用性以实际运行结果为准。
