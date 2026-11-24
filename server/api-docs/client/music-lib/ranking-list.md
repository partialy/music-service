# 榜单列表

`GET /api/v1/lib/ranking/list`

支持 `wy/kg/kw`。必填 `platform`。酷我可能返回 HTML 字符串，其余保留原始业务体。

分页默认 `offset=0`、`limit=20`，上限 `limit=100`。实际分页粒度以平台接口为准。

### 示例

```http
GET /api/v1/lib/ranking/list?platform=wy
```

响应遵循 `{ code, msg, data, success }`，业务结果位于 `data`。
