# music-service

NodeBase Server / Admin + 独立原生 Go music-lib 服务。Go 已接入 13 个音源，KG 独立 JS 已接入（KuGouMusicApi 1.6.3）；WY 独立 JS 已接入（NeteaseCloudMusicApi 4.34.1）；KG Lite 独立概念版复用 KG 1.6.3，platform=lite；QQ 独立 Python 已接入（QQMusicApi 0.9.1）。上游版本 v1.1.3-0.20261122145328-3c48a6bb2394。

## Docker Compose

完整操作步骤（一键打包、环境配置、宿主机反代托管 `web-admin`、启动、验收、备份与升级）：[手动部署指南](DEPLOYMENT.md)。

1. 一键打包发布目录（产物输出至 `release/docker/`，自动编译 `admin` 为静态目录 `web-admin/`，不打入后端 Docker 镜像）：
   - PowerShell：`.\scripts\pack-docker.ps1`（或 `node scripts/pack-docker.mjs`）
2. 上传 `release/docker/` 到服务器，复制 `.env.example` 为 `.env`，填写不同的 `MUSIC_GO_TOKEN`、`MUSIC_ADMIN_TOKEN`（至少 16 位随机字符）和 `COOKIE_ENCRYPTION_KEY`（64 位十六进制；已有数据库沿用原密钥）。
3. `docker compose up -d --build` 启动后端及五个音乐引擎容器。
4. 在宿主机（如 Nginx）直接托管 `web-admin/` 静态文件，并将 `/api/v1/` 和 `/upstream-docs/` 反向代理到 Docker `music-service`（参考 `deploy/nginx-admin.conf.example`）。

默认只发布 Node `127.0.0.1:3200` 供宿主机反代访问；Go 内部地址 http://music-go:3201，KG 内部地址 http://music-kg:3202，WY 内部地址 http://music-wy:3203，KG Lite 内部地址 http://music-kg-lite:3204，QQ Python 内部地址 http://music-qq:3205。需要远程直连容器端口时设置 `MUSIC_SERVICE_BIND`，并通过可信网关鉴权，尤其 `/api/v1/admin` 不可直接暴露公网。宿主机使用 HTTPS 反向代理时可配置 `TRUSTED_PROXIES` 以识别 `X-Forwarded-Proto`。数据库保存在 `music-data` 命名卷。不要随意 `docker compose down -v`。

独立升级 Go：docker compose up -d --build --no-deps music-go；独立升级 KG：docker compose up -d --build --no-deps music-kg；独立升级 WY：docker compose up -d --build --no-deps music-wy；独立升级 KG Lite：docker compose up -d --build --no-deps music-kg-lite。

Nacos 使用部署根目录的 `nacos-config.json`，容器以只读方式挂载。首次直接使用 Compose 前执行 `cp -n nacos-config.example.json nacos-config.json`。旧版首次升级时，先把 `server/nacos-config.json` 复制到根目录，再替换 `server/`。Nacos 注册默认关闭，启用前填写服务名、Nacos 地址及实例 IP，再设置 `REG_TO_NACOS=true`。注册端口、容器监听端口和宿主机映射端口均使用 `PORT`，默认 3200。通过 ZeroTier 部署时，实例 `ip` 和 `MUSIC_SERVICE_BIND` 填写网关可访问的宿主机 ZeroTier 地址。

## 本地开发
Go 1.25+、Node 22+。分别启动：
- 在 music-engine 目录执行 `bash prepare-upstream.sh`，再设置 MUSIC_GO_TOKEN 并执行 `go run .`（默认 127.0.0.1:3201）。Windows 可用 Git Bash 准备 Go 依赖。
- 复制 server/.env.example 到 server/.env（若已有则只补配置），MUSIC_GO_TOKEN 与 Go 相同，MUSIC_GO_URL=http://127.0.0.1:3201；npm run dev --prefix server。
- KG：从 upstream-sources/kg 的归档解包到 music-kg/upstream（tar --strip-components=1），进入 upstream 执行 pnpm install --prod --frozen-lockfile --ignore-scripts。回到 music-kg，设置 HOST=127.0.0.1、PORT=3202，执行 node bootstrap.cjs。Node 配置 MUSIC_KG_URL=http://127.0.0.1:3202。
- WY：npm ci --omit=dev --ignore-scripts --prefix music-wy；设置 HOST=127.0.0.1、PORT=3203，执行 node music-wy/bootstrap.cjs。Node 配置 MUSIC_WY_URL=http://127.0.0.1:3203。启动禁用 npm 版本检测及默认匿名注册网络请求。
- npm run dev --prefix admin（5200）。
- 不要把真实 .env、凭据、数据库或构建产物提交 Git。

## 接口与验证

三个 JS 引擎使用通用转发，原版路径、请求方法、请求体和 Cookie 无需逐项登记；直连和托管路由直接返回原生响应体及 HTTP 状态。详见 [JS 通用代理约定](server/api-docs/client/music-js/README.md)。
- /api/v1/kg/**：独立 KG 原版 HTTP；/api/v1/proxy/kg/**：通用代理，调用者 Cookie 优先，已确认的只读查询可读取 kg/adapter=kg 独立托管凭据。
- /api/v1/wy/**：独立 WY 原版 HTTP；/api/v1/proxy/wy/**：通用代理，调用者 Cookie 优先，已确认的只读查询可读取 wy/adapter=wy 专属凭据。
- /api/v1/kg-lite/**：独立酷狗概念版原生 HTTP；/api/v1/proxy/kg-lite/**：通用代理，调用者 Cookie 优先，已确认的只读查询可读取 kg/adapter=kg-lite 专属凭据，不回退普通 KG 或 Go。
- /api/v1/lib/platform/list：平台和支持动作。
- /api/v1/lib/**：直连原生业务；/api/v1/proxy/lib/**：受控托管凭据代理。
- 接口目录 server/api-docs/index.md，模型约定 server/api-docs/client/music-lib/README.md。
- Go、KG、KG Lite、WY 或 QQ 引擎离线时相应音乐接口 503，NodeBase 管理和健康接口仍可用。
- go test ./...（music-engine）；npm run smoke --prefix server；npm run typecheck --prefix admin。
- Go 运行时可设置 MUSIC_GO_URL、MUSIC_GO_TOKEN，再运行 node server/scripts/go-live-smoke.cjs（先编译 server）。

仅使用获授权的音乐内容和平台功能。平台实际可用性依赖网络、账号与上游；Apple/Spotify 试听限制保留，汽水实验扫码不开放，受保护的密钥及解密操作不提供公共 API。

## 上游授权
music-lib: https://github.com/guohuiyuan/music-lib/tree/3c48a6bb23944ee12c2ae286a68cb8ce44e768c7 ，AGPL-3.0；Go Bridge 使用原生库，许可证见 music-engine/LICENSE.upstream。对外部署或分发前须按适用许可提供对应源代码和声明，HTTP 隔离本身不解除许可义务。

KuGouMusicApi: https://github.com/MakcRe/KuGouMusicApi/tree/786fe07514b99158d19b24f7f5cea11977a1db67 ，MIT。独立镜像使用基于该 commit 的本地 1.6.3-local-20261212 固定源码归档与 pnpm lockfile 构建。关闭原版 URL 共享缓存和请求日志中的业务响应，保留原生模块行为。仅学习研究和授权用途。

NeteaseCloudMusicApi 4.34.1: https://registry.npmjs.org/NeteaseCloudMusicApi ，MIT，原版 npm tgz 与锁文件安装。

## 源码备份与恢复

upstream-sources/ 跟踪四个上游当前固定版原始归档（另含 Go x/text 依赖），约 14 MB。各 Dockerfile 默认从项目本地备份构建、核验 SHA256，不再下载主项目源码。Go 可使用本地 Go Module proxy；JS 依赖仍需 npm/pnpm 缓存或网络。恢复和升级说明见 upstream-sources/README.md。不含 node_modules、账号、运行数据，也不保证音乐站点接口本身永久可用。

## 原版接口文档

Admin 侧栏原版接口文档（/upstream-api-docs），可切换 WY/KG/KG Lite/QQ 和原版首页/文档、刷新、新窗口打开。开发环境 5200 由 Vite 代理，生产 3200 由 Node 同源提供。/upstream-docs/wy/、/upstream-docs/kg/ 和 /upstream-docs/kg-lite/ 对应原版首页，其 docs/ 对应内置原版文档。Node 只转发固定静态资源，原版示例的已公开查询使用统一 API，其他内部演示不开放。Docsify 4.13.1 本地资源，保留原版 Markdown 和 Vue 主题，不加载第三方脚本、Service Worker 或远程字体；外部图徽可能不显示。三个 JS 子服务无需额外发布端口。

## 酷狗概念版（KG Lite）

使用与 music-kg 完全相同的 Dockerfile 及原版归档，独立进程启动：HOST=0.0.0.0、PORT=3204、platform=lite。普通版仍为 platform=""，两者不共用托管 Cookie；模块日志分别为 kg、kg-lite，平台均为 kg。概念版复用 KG 通用代理，实际业务能力取决于概念版上游。

已有部署更新代码后执行 docker compose -p music-service up -d --build music-service music-kg-lite 即可，无需修改已有 .env 或重建其他引擎。MUSIC_KG_LITE_TIMEOUT_MS 可选，默认 30000；本地开发使用 MUSIC_KG_LITE_URL=http://127.0.0.1:3204，并在独立终端设置 platform=lite、PORT=3204 启动 music-kg/bootstrap.cjs。

## 独立 Cookie 配置

Admin 平台 Cookie 按引擎 / 音源选择 kg、wy、kg-lite、lib-kg、lib-wy、lib-qq 等全部 17 项（新增独立 qq）。数据库沿用平台 + 适配器加密存储，无需迁移。Proxy 调用者 Cookie 优先；无调用者 Cookie 时按路径（lib 再按 platform）读取对应的托管配置，保留共享账号授权边界。所有 proxy 均不透传 Set-Cookie，直连保留多条 Cookie 并映射作用域。Go /invoke 协议不变，SDK 默认 Transport 使用独立调用进程收集同平台响应 Cookie；Spotify 自建 Transport 目前不支持完整采集。更新时重建 music-service 和 music-go。

## QQ Python 独立子服务

新增 music-qq（内部 3205，不映射宿主端口）。已有部署上传最新 release/docker 后执行：

    docker compose -p music-service config --quiet
    docker compose -p music-service up -d --build --no-deps music-qq music-service
    docker compose -p music-service ps
    curl -fsS http://127.0.0.1:3200/qq/openapi.json

MUSIC_QQ_TIMEOUT_MS 可选（默认 30000），本地 MUSIC_QQ_URL 默认 http://127.0.0.1:3205。解包 upstream-sources/qq 中固定归档后 uv sync --group web --no-dev --locked；设置 QQMUSIC_SERVER_HOST=127.0.0.1、QQMUSIC_SERVER_PORT=3205、QQMUSIC_CREDENTIAL_ENABLED=false，再执行 uv run --no-sync web/run.py。

四套 QQ 前缀 /qq、/proxy/qq、/api/v1/qq、/api/v1/proxy/qq 全部保留上游 JSON/HTTP 状态，不新增 success 或外层 data。个人 Cookie 或 X-Music-Credential 由网关转换为 Python 标准字段。QQ Python 托管 adapter=qq 与 Go adapter=lib 独立；原 Go 路由及 SDK 保持。私有接口与取链不缓存；托管仅开放明确只读路径。通过 music-qq/patches 修复上游 /login/check_expired，返回 data.expired 布尔值；收藏专辑空集合返回正常。详见 server/api-docs/client/music-qq/README.md。Admin 文档 /upstream-docs/qq/docs/ 以本地 Swagger 渲染原生 OpenAPI（只读，公开搜索另可在统一接口文档试调）。

QQMusicApi: https://github.com/L-1124/QQMusicApi，GPL-3.0-or-later，归档来自本地实测 0.9.1 源码副本，官方 tag v0.9.1 (6947a13)；LICENSE 在归档内。部署、分发和账号使用须符合适用许可及平台授权。Windows 解包启动、真实 VIP 查询、mock 全量回归与打包已通过；Linux Docker 构建及生产签名网关联调待验收。

## ACR image publishing

GitHub Actions builds five Linux AMD64 images in one project-specific ACR repository. See [ACR deployment](deploy/ACR-DEPLOY.md) and [pull-only Compose](compose.acr.yaml).
