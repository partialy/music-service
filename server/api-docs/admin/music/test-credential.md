# 检测已保存的托管凭据

`POST /api/v1/admin/credentials/:platform/test`

调用 Go 原生搜索检查上游可达性，不是 VIP 权益验证。adapter 省略或 lib，未配置凭据或引擎不可用返回 503。响应不含凭据。

platform=kg&adapter=kg（adapter 为查询参数，platform 为路径参数）检测独立 KG JS 原生搜索，不使用 Go 凭据。

PUT /api/v1/admin/credentials/wy?adapter=wy 保存专属凭据；POST /api/v1/admin/credentials/wy/test?adapter=wy 检查 WY 原生搜索。

概念版：platform=kg，adapter=kg-lite；独立保存、检测及停用，不与 kg 或 lib 凭据共用。
