# 创建扫码会话

`POST /api/v1/admin/music/login/create`

需 X-Music-Admin-Token（MUSIC_ADMIN_TOKEN）。JSON：{"platform":"wy","loginType":""}。QQ 可选 qq/wx。返回 sessionId、QR URL 等，不返回原始 key 或 extra。汽水实验扫码暂不开放。