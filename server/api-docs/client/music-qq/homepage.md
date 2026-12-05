# 用户主页

GET /api/v1/qq/user/:euin/homepage

路径 euin 取自本人 Cookie 的加密用户标识，URL 解码一次后按路径编码。调用者明确提供本人凭据用于身份验证，公开主页可访问不能证明会话有效。data.base_info 为原生用户资料。
