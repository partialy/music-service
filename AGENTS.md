# music-service 项目约定

- `server/` 提供 Node API 及管理接口，`music-engine/` 承载 Go music-lib 音源，`music-kg/`、`music-wy/` 和 `music-qq/` 提供独立原生代理，`admin/` 为管理端前端源码。
- `admin/` 静态页面不打包进 Docker 镜像（`Dockerfile` 仅构建和运行 `server/`）。生产发布通过一键打包脚本 `scripts/pack-docker.ps1`（或 `node scripts/pack-docker.mjs`）产出 `release/docker/`，其中已构建的前端静态产物位于 `release/docker/web-admin/`，由宿主机直接托管并反向代理 `/api/v1/` 与 `/upstream-docs/` 至 Docker `server`（参考 `deploy/nginx-admin.conf.example`）。
- Docker 代理部署在重启 Docker 前检查上游连通性，PyPI 使用 QQ 锁定依赖 idna 的单包索引，避免下载全量索引。
- Node 服务按 `REG_TO_NACOS` 开关决定是否读取根目录 `nacos-config.json` 并注册到 Nacos。Compose 只读挂载配置，发布提供 `nacos-config.example.json`，升级时保留根目录配置。默认关闭，注册端口取 `PORT`。`server/nacos-sdk/` 复制自 `mix-api-cookie/src/nacos`，由服务启动和停机流程统一管理注册与注销。
- `sdk/` 是独立构建的 TypeScript 客户端包，供 PisaMusic yixi 等调用。`sdk/src/gateway/` 复用 `mix-api-cookie/src/SDK` 的签名与解密实现，更新网关协议时同步原 SDK 文件。
- SDK 按音源目录组织，共用 `sdk/src/transport.ts` 的签名和响应处理。新增 Go 音源通过 `sdk/src/go-source.ts` 复用搜索、取链和音质接口。SDK 歌曲时长单位为毫秒，`playback` 保留原生取链字段。
- 酷我、汽水、咪咕、QQ 音乐的三类搜索，千千的歌曲和专辑搜索，以及 5sing、哔哩哔哩的歌曲和歌单搜索支持 `page` 和 `limit`，服务端默认第 1 页、每页 10 条。千千歌单搜索因上游返回 `23001` 暂未开放。构建时运行 `music-engine/prepare-upstream.sh` 将 `music-engine/patches/` 应用到 Go vendor 副本。
- 已接入 SDK 的 Go 音源返回静态音质目录。指定歌曲的可用音质以 `/song/url/quality` 的实际结果为准。酷我取 URL 使用原生 RID，其他音源优先传搜索结果的 `playback`。
- Jamendo 搜索使用上游 `offset` 和 `limit`，歌单搜索为实验能力。JOOX 在上游混合搜索的有限结果内分页，支持 `country`、`lang` 搜索参数。
- Apple Music 与 Spotify 的歌曲、专辑、歌单搜索均支持分页，默认第 1 页、每页 10 条。Apple Music 每页最多 25 条，Spotify 每页最多 10 条且偏移量不得超过 1000。两个音源仅提供 `preview` 音质和试听地址。
- 音源接口的内网联调原始响应存放在 `docs/data/`，接口目录见 `server/api-docs/`。
- 管理端接口不校验跨域来源，也不强制 HTTPS 登录；会话 Cookie 的 `Secure` 仅跟随实际 HTTPS 请求，网络边界与访问认证由宿主机网关负责。

- WY、KG、KG Lite 的直连和托管路由直接返回子服务的响应体及 HTTP 状态。包括短路径和 /api/v1 路径，托管响应仍执行凭据泄漏检查。
- QQ Python 0.9.1 通过 music-qq:3205；四套 /qq、/proxy/qq、/api/v1/qq、/api/v1/proxy/qq 保留原生响应，不增加 envelope；qq 独立于 lib-qq，凭据适配仅作用于 QQ Python。个人校验必须显式本人 Cookie，禁用共享回退，原 Go QQ 不改。

- QQ 歌曲楼中楼走匿名 GET `/qq/song/{biz_id}/comments/replies`，由 `music-qq/patches/0004-song-comment-replies.patch` 接入。主评 ID、末条回复序号和分页规则见 [QQ 接口](server/api-docs/client/music-qq/README.md)。

- GitHub Actions ACR: see deploy/ACR-DEPLOY.md. Use one dedicated music-service image repository with server/go/kg/wy/qq tag prefixes; KG Lite shares KG. Main pushes select changed images since the last successful main publication. Build and test all selected images on one runner, then log in once and push with retries. Version tags publish without moving latest. Use compose.acr.yaml for pull-only deployment; keep the original Compose project and volumes.

- 网关请求日志统一在音源路由采集。成功只留摘要；HTTP >= 400（含取消的 499）原始详情以明文 JSON 落库，最多保留 200 条并随摘要保留期和清理动作级联删除，可在管理面板「请求日志」直接点击查看。单侧正文最多保留 256 KiB，记录采集字节数和截断状态。

- 三方红心与单曲音质接口见 server/song-metadata-api.md：个人凭据独立、红心不缓存、匿名音质复用有界 LRU。

- KG/KG Lite 使用 1.6.3-local-20261212 固定快照；新概念版会员、听歌排行及历史接口只接受显式个人 Cookie 请求头，不使用共享账号、不缓存。Docker 子服务继续使用独立 bootstrap，不注册 Nacos；仅主服务按 REG_TO_NACOS 配置注册。
