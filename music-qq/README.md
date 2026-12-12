# music-qq
固定 QQMusicApi Python 0.9.0 本地已测源码归档，GPL-3.0-or-later，见 upstream-sources/qq 和其中 LICENSE。独立 Python 进程，内部端口 3205；关闭上游共享凭据池及内层 IP 限流（由 music-service 网关负责），单 worker。命名卷只用于设备运行状态；不写入账号凭据。构建采用上游 Python 3.12 基础镜像及 uv 0.11.24 锁定依赖；Linux 容器构建仍需验收。无公开端口。

## 本地维护补丁
- 0001-check-expired-result.patch：只改变过期检查 Web 接口，将布尔结果放在 data.expired；不改变其他 bool 操作。
- 0002-empty-favorite-albums.patch：修复空收藏专辑的缺失字段，非空异常仍严格校验。
- 0003-search-response-compat.patch：兼容搜索结果字段差异。
- 0004-song-comment-replies.patch：按主评论 ID 分页读取歌曲回复，保留引用目标。见[接口约定](../server/api-docs/client/music-qq/README.md)。

构建时解包后按文件名应用，禁止 fuzzy 匹配及静默跳过，原归档 SHA256 不变。test_patches.py 在已安装锁定依赖的补丁源码目录运行（设置 PYTHONPATH 为该目录）。
升级应同时重建 music-service 与 music-qq；新版 Admin 检测不把旧版歧义响应解释为有效或过期。
