# JSON 请求体传入 cookie 字符串

`PUT /api/v1/admin/credentials/:platform`

JSON 请求体传入 cookie 字符串。可用查询参数 adapter=lib 指定 Go 引擎，省略则使用平台默认。酷狗独立 JS 服务使用 adapter=kg，专属凭据不与 Go 共享。服务端加密保存。

网易云独立 JS 使用 platform=wy、adapter=wy，凭据不与 Go 共用。

概念版：platform=kg，adapter=kg-lite；独立保存、检测及停用，不与 kg 或 lib 凭据共用。
