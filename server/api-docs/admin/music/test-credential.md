# 使用托管 Cookie 检测酷狗接口

`POST /api/v1/admin/credentials/:platform/test`

当前仅支持 `kg` 的默认或 `kg` 适配器。检测使用现有酷狗搜索接口，仅检查上游可达性，不证明账号权益。其他平台或 `lib` 适配器等待 Go 引擎接入，返回 HTTP 503。响应不含 Cookie。