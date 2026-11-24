# 搜索歌曲（代理）

`GET /api/v1/proxy/lib/song/search`

必填 `platform`、`keyword`。支持 `wy/kg/kw/qq/migu/fivesing/joox/bilibili/jamendo`，各平台返回自己的搜索结果。

代理使用后台配置的托管 Cookie。缺失或停用时返回 HTTP 503。5sing 公开搜索仅支持匿名直连。

```http
GET /api/v1/proxy/lib/song/search?platform=wy&keyword=晴天
```
