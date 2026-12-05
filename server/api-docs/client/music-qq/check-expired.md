# 登录过期检查

GET /api/v1/qq/login/check_expired（也可 /qq/login/check_expired）

必须传本人 Cookie/X-Music-Credential。本项目通过 0001-check-expired-result.patch 修复原版布尔封装。HTTP200、code=0、data.expired 为布尔值，true=已过期，false=未过期。缺少有效凭据为 HTTP401；网络异常、旧版响应或缺少布尔字段均为未知，不能误判过期。网关不改上游响应。
