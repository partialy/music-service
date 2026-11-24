# 保存独立 Cookie

PUT /api/v1/admin/credentials/:platform

JSON 请求体为 {"cookie":"调用者合法 Cookie"}。服务端加密保存，不返回 Cookie 内容。

Admin 配置目标与请求映射：

| 配置目标 | 保存接口 |
| --- | --- |
| kg | PUT /api/v1/admin/credentials/kg?adapter=kg |
| wy | PUT /api/v1/admin/credentials/wy?adapter=wy |
| kg-lite | PUT /api/v1/admin/credentials/kg-lite |
| lib-kg | PUT /api/v1/admin/credentials/lib-kg |
| lib-wy、lib-qq、lib-kw 等 | PUT /api/v1/admin/credentials/lib-音源标识 |

Go 支持全部 13 个音源；旧 platform=音源、adapter=lib 参数继续兼容。历史省略 adapter 的接口维持旧 Go 默认配置语义，同音源明确 lib 配置优先于历史默认配置。不在不同适配器或不同音源之间回退。停用和检测使用相同目标（检测在路径后加 /test，query adapter 不变）。