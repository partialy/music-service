# 登录过期检查

GET /api/v1/qq/login/check_expired（也可 /qq/login/check_expired）

必须传本人 Cookie/X-Music-Credential。Python 0.9.0 Web 层 true 表示过期却封装为 code=0、data=null；false 表示未过期封装为 code=-1、msg=操作失败、data=null。只在 HTTP200 与该版本的此端点使用此反向约定，其他响应/网络异常为未知。网关不改原响应。
