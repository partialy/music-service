# 检测已保存的托管凭据

`POST /api/v1/admin/credentials/:platform/test`

调用 Go 原生搜索检查上游可达性，不是 VIP 权益验证。adapter 省略或 lib，未配置凭据或引擎不可用返回 503。响应不含凭据。