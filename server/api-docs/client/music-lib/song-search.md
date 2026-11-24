# 搜索歌曲

`GET /api/v1/lib/song/search`

必填 `platform`、`keyword`。支持 `wy/kg/kw/qq/migu/fivesing/joox/bilibili/jamendo/soda/apple`，各平台返回自己的搜索结果。

### 示例

```http
GET /api/v1/lib/song/search?platform=wy&keyword=晴天
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。

汽水使用 `platform=soda`，可用 `offset` 和 `limit`。当前使用汽水 Web 搜索，上游返回空回包时返回 HTTP 502 并注明原因。原始回包缺少结果结构时标记业务失败并保留回包。Go 上游的搜索还包含其他回退路径。Apple 使用 `platform=apple`，可选两位地区码 `country`（默认 US）和 `limit`。

```http
GET /api/v1/lib/song/search?platform=apple&keyword=hello&country=US
```

```http
GET /api/v1/lib/song/search?platform=soda&keyword=晴天
```
