# 检测已保存的独立凭据

POST /api/v1/admin/credentials/:platform/test

按保存接口的目标与 adapter 检测。KG、KG Lite、WY 检测各自的 JS 原生搜索；lib-音源（或平台 + adapter=lib）调用 Go 原生搜索。未配置凭据或引擎不可用返回 503；响应不含凭据，不代表已验证 VIP 权益。