# 平台能力列表

`GET /api/v1/proxy/lib/platform/list`

无平台参数。返回全部 13 音源、原生名称、可用 action、实验能力与限制。

直连可用 X-Music-Credential 请求头提供调用者自己授权的原生配置；勿在 URL 或试调填写秘密。

### 请求示例

```http
GET /api/v1/proxy/lib/platform/list
```

### 响应

统一外层 { code, msg, data, success }，成功 code=0。data 类型：平台能力数组，保留原生 Go JSON，空结果遵循原生返回。

HTTP 400 参数错误、501 不支持、502 上游错误、503 引擎/凭据不可用或繁忙、504 超时。音频仅在授权范围使用，Apple/Spotify 试听限制不变。网络可用性以实际运行结果为准。
