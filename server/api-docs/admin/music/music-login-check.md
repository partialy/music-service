# 检查扫码会话

`POST /api/v1/admin/music/login/check`

需 X-Music-Admin-Token。JSON：{"sessionId":"创建接口返回的 sessionId"}。成功后加密保存 lib 凭据，仅返回 source/status。会话有效期五分钟，重启后重新扫码。