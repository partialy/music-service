# QQ VIP 详情

GET /api/v1/qq/user/get_vip_info（也可 /qq/user/get_vip_info）

本人 Cookie/X-Music-Credential，不使用共享池。先调用 check_expired。HTTP200 且原生 code=0，data.svip、data.identity.vip/huge_vip 为独立会员标志，identity.huge_vip_end 为豪华绿钻期限；userinfo.expire 不作为通用到期。有效会话和完整字段是判非会员前提，异常未知。不包响应。
