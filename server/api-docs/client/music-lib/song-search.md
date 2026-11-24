# 搜索歌曲

`GET /api/v1/lib/song/search`

必填 `platform`、`keyword`。支持 `wy/kg/kw/qq/migu/fivesing/joox/bilibili/jamendo`，各平台返回自己的搜索结果。

### 示例

```http
GET /api/v1/lib/song/search?platform=wy&keyword=晴天
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
