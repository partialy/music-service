# 搜索歌曲（代理）

`GET /api/v1/proxy/lib/song/search`

必填 `platform`、`keyword`。支持 `wy/kg/kw/qq/migu/fivesing/joox/bilibili/jamendo/soda/apple`，各平台返回自己的搜索结果。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/song/search?platform=wy&keyword=晴天
```

汽水使用 `platform=soda`，可用 `offset` 和 `limit`。依次尝试配置的授权 PC 搜索服务、Web、Android。任一分支返回有效结果即透传其原始 JSON，空结果属于成功。各路径均失败时返回 HTTP 502，消息按分支列出失败原因。PC 分支由部署侧提供授权搜索服务，默认跳过。Apple 使用 `platform=apple`，可选两位地区码 `country`（默认 US）和 `limit`。

```http
GET /api/v1/proxy/lib/song/search?platform=apple&keyword=hello&country=US
```

```http
GET /api/v1/proxy/lib/song/search?platform=soda&keyword=晴天
```
