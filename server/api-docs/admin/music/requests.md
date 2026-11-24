# 音乐请求明细

`GET /api/v1/admin/music/requests`

筛选参数为 `from`、`to`（毫秒时间戳）、`module`（lib 或 kg）、`platform`、`mode`（direct 或 proxy）、`offset` 和 `limit`。返回分页列表及每条请求的 HTTP 状态、业务结果和耗时。
