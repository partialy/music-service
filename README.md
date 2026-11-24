# music-service

NodeBase Server / Admin + 独立原生 Go music-lib 服务。Go 已接入 13 个音源，KG 独立 JS 已接入（KuGouMusicApi 1.6.3）；WY 独立 JS 仍预留。上游版本 v1.1.3-0.20261122145328-3c48a6bb2394。

## Docker Compose

1. 复制根目录 .env.example 为 .env，填写不同的 MUSIC_GO_TOKEN、MUSIC_ADMIN_TOKEN（至少 16 位随机字符）和 COOKIE_ENCRYPTION_KEY（64 位十六进制；已有数据库沿用原密钥）。
2. docker compose up -d --build
3. http://127.0.0.1:3200/ 进入 Admin，接口文档页面可试调 GET/POST 音乐 API。

只发布 Node 3200，默认绑定 127.0.0.1；Go 内部地址 http://music-go:3201，KG 内部地址 http://music-kg:3202。需要远程访问时设置 MUSIC_SERVICE_BIND，并通过可信网关鉴权，尤其 /api/v1/admin 不可直接暴露公网。数据库保存在 music-data 命名卷。不要随意 docker compose down -v。

独立升级 Go：docker compose up -d --build --no-deps music-go；独立升级 KG：docker compose up -d --build --no-deps music-kg。

## 本地开发
Go 1.25+、Node 22+。分别启动：
- 在 music-engine 目录设置 MUSIC_GO_TOKEN，go run .（默认 127.0.0.1:3201）。
- 复制 server/.env.example 到 server/.env（若已有则只补配置），MUSIC_GO_TOKEN 与 Go 相同，MUSIC_GO_URL=http://127.0.0.1:3201；npm run dev --prefix server。
- KG：在 music-kg 下 git clone https://github.com/MakcRe/KuGouMusicApi.git upstream，再进入 upstream，git checkout --detach 786fe07514b99158d19b24f7f5cea11977a1db67，pnpm install --prod --frozen-lockfile --ignore-scripts。回到 music-kg，PowerShell 设置 $env:HOST="127.0.0.1"; $env:PORT="3202"，执行 node bootstrap.cjs。Node 配置 MUSIC_KG_URL=http://127.0.0.1:3202。
- npm run dev --prefix admin（5200）。
- 不要把真实 .env、凭据、数据库或构建产物提交 Git。

## 接口与验证
- /api/v1/kg/**：独立 KG 原版 HTTP；/api/v1/proxy/kg/**：受控只读代理，使用 kg/adapter=kg 独立凭据。自身账号接口及授权音频仅直连，不允许共享凭据。
- /api/v1/lib/platform/list：平台和支持动作。
- /api/v1/lib/**：直连原生业务；/api/v1/proxy/lib/**：受控托管凭据代理。
- 接口目录 server/api-docs/index.md，模型约定 server/api-docs/client/music-lib/README.md。
- Go 或 KG 引擎离线时相应音乐接口 503，NodeBase 管理和健康接口仍可用。
- go test ./...（music-engine）；npm run smoke --prefix server；npm run typecheck --prefix admin。
- Go 运行时可设置 MUSIC_GO_URL、MUSIC_GO_TOKEN，再运行 node server/scripts/go-live-smoke.cjs（先编译 server）。

仅使用获授权的音乐内容和平台功能。平台实际可用性依赖网络、账号与上游；Apple/Spotify 试听限制保留，汽水实验扫码不开放，受保护的密钥及解密操作不提供公共 API。

## 上游授权
music-lib: https://github.com/guohuiyuan/music-lib/tree/3c48a6bb23944ee12c2ae286a68cb8ce44e768c7 ，AGPL-3.0；Go Bridge 使用原生库，许可证见 music-engine/LICENSE.upstream。对外部署或分发前须按适用许可提供对应源代码和声明，HTTP 隔离本身不解除许可义务。

KuGouMusicApi: https://github.com/MakcRe/KuGouMusicApi/tree/786fe07514b99158d19b24f7f5cea11977a1db67 ，MIT。独立镜像固定原版 commit 与 pnpm lockfile 构建。关闭原版 URL 共享缓存和请求日志中的业务响应，保留原生模块行为。仅学习研究和授权用途。
