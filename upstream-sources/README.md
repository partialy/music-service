# 上游固定版本原始源码备份

2026-11-30 核对上游最新版本。备份与项目使用版本一致，Git 跟踪原始发布包，不跟踪 node_modules、账号或运行数据。

| 项目 | 来源 | 固定版本 | 许可证 |
| --- | --- | --- | --- |
| music-lib | https://github.com/guohuiyuan/music-lib | 7c384c2e7e2deafbb75d2e38711a931f50689903 / v1.1.3-0.20261126105644-7c384c2e7e2d | AGPL-3.0 |
| KuGouMusicApi | https://github.com/MakcRe/KuGouMusicApi | 1.6.3 / 786fe07514b99158d19b24f7f5cea11977a1db67 | MIT |
| NeteaseCloudMusicApi | https://registry.npmjs.org/NeteaseCloudMusicApi | 4.34.1 / f653cc3ba2b5d63a098d7e7c3e077796848fad94 | MIT |
| golang.org/x/text | https://proxy.golang.org/golang.org/x/text | v0.39.0 | BSD-3-Clause |

Go 使用官方 Go Module zip/mod/info，包含实际构建需要的全部两项模块；go.sum 验证模块内容。KG 原版固定 commit 归档保留用于回滚；当前使用 1.6.3-local-20261212 本地源码快照（基于原版归档，仅覆盖已核对的 23 个更新/新增文件，未核实新的上游 commit）。WY 使用官方 npm tgz，SHA1 4ec9c5b9a2b99b81598bcd5ce120831b3efe6316，与 npm registry 及原 yarn.lock 的 integrity 一致。

`music-engine/prepare-upstream.sh` 生成 Go vendor 目录，并将 `music-engine/patches/` 下的补丁应用到构建副本。更新 music-lib 版本时同步核对这些补丁。

SHA256SUMS 记录原始文件的校验值；在此目录 Linux 可执行 sha256sum -c SHA256SUMS，Windows 可执行 Get-FileHash 对照。Docker 默认使用本地归档，不再依赖三个主项目的发布渠道。Go 模块依赖可从本地文件代理恢复；JS 传递依赖、pnpm 工具、基础镜像及 apt 软件包仍需缓存或网络。此备份不保证音乐平台接口本身永久可用。

升级：先核实新版本及许可、下载原始归档、校验并保留旧版，再同步 Dockerfile、package.json/lockfile、Go 版本、接口能力和测试，重新生成校验清单。不自动跟踪 latest，不修改原始归档。


2026-11-30：music-lib 更新至 11 月 26 日 HEAD，修复网易云搜索 502；Go Module zip 校验与 Go checksum database 一致，全部现有补丁应用检查通过。旧版 zip/mod/info 和 SHA-256 保留供回滚。


2026-12-19: QQMusicApi Python 0.9.1 (https://github.com/L-1124/QQMusicApi), GPL-3.0-or-later. 固定归档来自已实测的本地源码副本，官方 tag v0.9.1 (6947a13)；SHA256SUMS 固定内容。不含虚拟环境、账号、运行数据。保留 LICENSE、README、锁文件及运行源码。
