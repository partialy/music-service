# 搜索歌曲

`GET /api/v1/lib/song/search`

必填 `platform`、`keyword`。支持 `wy/kg/kw/qq/migu/fivesing/joox/bilibili/jamendo/soda/apple`，各平台返回自己的搜索结果。

### 示例

```http
GET /api/v1/lib/song/search?platform=wy&keyword=晴天
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。

汽水使用 `platform=soda`，可用 `offset` 和 `limit`。上游 Web 搜索返回空回包或缺少结果结构时标记业务失败。Apple 使用 `platform=apple`，可选两位地区码 `country`（默认 US）和 `limit`。

```http
GET /api/v1/lib/song/search?platform=apple&keyword=hello&country=US
```

```http
GET /api/v1/lib/song/search?platform=soda&keyword=晴天
```
