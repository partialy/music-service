# 代理平台能力

`GET /api/v1/proxy/lib/platform/list`

无需参数，返回平台代码及其 `actions`。这个发现接口不调用上游，也无需托管 Cookie。对实际代理调用仍需为目标平台配置凭据。

```http
GET /api/v1/proxy/lib/platform/list
```
