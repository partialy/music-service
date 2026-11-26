# 指定音质播放地址

`POST /api/v1/lib/song/url/quality`

platform 可选 wy/kg/kw/qq/migu/qianqian/soda/fivesing/jamendo/joox/bilibili/apple/spotify，也接受 netease/kugou/kuwo。先用 platform/list 确认能力。 JSON body 中 song 通常使用原生搜索/解析结果完整对象，保留 extra、link、source。quality 使用原生音质标识。 酷我可只传 `song.id`（RID）和 `song.source: "kuwo"`。音质可用 `auto`、`standard`、`high`、`lossless`、`hires`，也接受 `exhigh` 等对应别名。

直连可用 X-Music-Credential 请求头提供调用者自己授权的原生配置；勿在 URL 或试调填写秘密。

### 请求示例

```http
POST /api/v1/lib/song/url/quality
Content-Type: application/json

{
    "platform":  "wy",
    "song":  {
                 "id":  "186016",
                 "name":  "晴天",
                 "artist":  "周杰伦",
                 "album":  "",
                 "album_id":  "",
                 "duration":  0,
                 "size":  0,
                 "bitrate":  0,
                 "source":  "netease",
                 "url":  "",
                 "ext":  "",
                 "cover":  "",
                 "link":  ""
             },
    "quality":  "auto"
}
```

```json
{
    "platform":  "wy",
    "song":  {
                 "id":  "186016",
                 "name":  "晴天",
                 "artist":  "周杰伦",
                 "album":  "",
                 "album_id":  "",
                 "duration":  0,
                 "size":  0,
                 "bitrate":  0,
                 "source":  "netease",
                 "url":  "",
                 "ext":  "",
                 "cover":  "",
                 "link":  ""
             },
    "quality":  "auto"
}
```

### 响应

统一外层 { code, msg, data, success }，成功 code=0。data 类型：string，保留原生 Go JSON，空结果遵循原生返回。

HTTP 400 参数错误、501 不支持、502 上游错误、503 引擎/凭据不可用或繁忙、504 超时。音频仅在授权范围使用，Apple/Spotify 试听限制不变。网络可用性以实际运行结果为准。
