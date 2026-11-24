# 歌曲详情

`GET /api/v1/proxy/lib/song/detail`

Bilibili 传 `platform=bilibili` 和 `id`（BVID）。返回原始详情，默认分 P 的 CID 可从业务体的 `data.cid` 读取，其他分 P 可查看 `data.pages`。此代理接口需要托管 Cookie。

```http
GET /api/v1/proxy/lib/song/detail?platform=bilibili&id=BV1smyDzEEqp
```

汽水使用公开详情，传 `platform=soda` 和数字曲目 ID。Apple 传 `platform=apple` 和数字 `trackId`，可选 `country`（默认 US）。

```http
GET /api/v1/proxy/lib/song/detail?platform=soda&id=7304719759323564095
```

```http
GET /api/v1/proxy/lib/song/detail?platform=apple&id=720000159&country=US
```
