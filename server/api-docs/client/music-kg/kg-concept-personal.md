# KG / KG Lite 概念版个人接口（2026-12-12）

使用 /api/v1/kg 或 /api/v1/kg-lite 前缀，返回原生响应。个人接口需通过 Cookie 或 X-Music-Credential 提供本人 userid/token，不使用托管账号且不缓存。

| 路径 | 功能 |
|---|---|
| /user/batch/union/vipinfo/v1 | 概念版会员结构及成长等级 |
| /youth/listen/level/rank | 听歌等级排行 |
| /youth/listen/rank | 个人听歌排行 |
| /youth/listen/rank/total | 听歌总数及封面 |
| /youth/playhistory/get | 云端历史拉取 |
| /youth/playhistory/upload | 云端历史同步（写操作，仅本人授权） |

详细参数及原生响应见镜像归档 docs/README.md 与对应 module 源码。生产中只允许授权用途，未自动调用历史上传接口。
