# Go 引擎状态

`GET /api/v1/admin/music/engine`

返回 available、status、upstream、platforms；Go 不可达时 available=false。健康不代表各上游网络可用。