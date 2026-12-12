# QQ Python 原生 HTTP 接口

四个前缀 /qq、/proxy/qq、/api/v1/qq、/api/v1/proxy/qq 均原生响应，不新增外层 success 或 data。网关异常才使用既有统一错误结构。原版 OpenAPI：/qq/openapi.json；Admin 本地 Swagger：/upstream-docs/qq/docs/（只读文档）；公开搜索可使用统一接口试调。/qq/swagger 等文档路径跳转至安全文档查看器。

通过 Cookie 或 X-Music-Credential 请求头传本人原始 QQ Cookie 或 Python 标准 Cookie，网关负责转换。禁止查询参数传 Cookie。X-Music-Credential 优先；未验证或明确无效不回退托管账号。QQ Python 托管适配器 qq 与 Go lib-qq 隔离，托管仅允许已确认公开 GET/HEAD，私人接口与写操作需本人凭据。个人接口、取链与托管请求均不缓存。只有匿名明确公开查询可缓存，业务 code=0 且数据非空。Go QQ 接口和旧 SDK 不变。

已通过补丁修复 0.9.0 的 check_expired 布尔封装（data.expired）及收藏专辑空列表 HTTP500，详见 check-expired.md。真实超级会员在本地网关四套路径均通过，生产部署后再验收。账号及完整音频地址不可写入日志或源码仓库。

## 歌曲楼中楼

匿名请求 `GET /qq/song/{biz_id}/comments/replies`。路径使用数字歌曲 ID，`root_cm_id` 传热评或最新评论行的 `cmid` 原字符串并按查询参数编码。页码 `page_num` 从 1 开始，`page_size` 支持 1 到 20，默认 20。首页省略 `last_comment_seq_no`，续页传上一页最后一条回复的 `seq_no` 字符串。

成功响应沿用 `code=0` 和 `data.comments[]`。回复目标见 `replied_comments[0]` 的 `CmId`、`EncryptUin`、`Nick`。以 `data.has_more` 判断是否续页，`data.total` 在续页可能为 0，首页总数也可能高于可见回复条数。
