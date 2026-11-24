# Bilibili 视频详情

`GET /api/v1/proxy/lib/song/detail`

必填 `platform=bilibili` 和 `id`（BVID）。返回原始详情，默认分 P 的 CID 可从业务体的 `data.cid` 读取，其他分 P 可查看 `data.pages`。此代理接口需要托管 Cookie。

```http
GET /api/v1/proxy/lib/song/detail?platform=bilibili&id=BV1smyDzEEqp
```
