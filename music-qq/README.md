# music-qq
固定 QQMusicApi Python 0.9.0 本地已测源码归档，GPL-3.0-or-later，见 upstream-sources/qq 和其中 LICENSE。独立 Python 进程，内部端口 3205；关闭上游共享凭据池及内层 IP 限流（由 music-service 网关负责），单 worker。命名卷只用于设备运行状态；不写入账号凭据。构建采用上游 Python 3.12 基础镜像及 uv 0.11.24 锁定依赖；Linux 容器构建仍需验收。无公开端口。
