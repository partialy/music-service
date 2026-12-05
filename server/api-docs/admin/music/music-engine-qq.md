# QQ Python 引擎状态

GET /api/v1/admin/music/engine/qq

返回 available、version（0.9.0）、upstream（固定源码归档标识）。仅检测独立 Python HTTP 进程，不验证会员权益。Admin 凭据选择 QQ Python（platform=qq, adapter=qq），与 lib-qq 隔离。检测凭据时先校验过期，再读取会员详情；有效非会员也可通过连接测试。
