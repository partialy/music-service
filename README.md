# music-service

NodeBase Server / Admin + 独立原生 Go music-lib 服务。Go 已接入 13 个音源，KG/WY 独立 JS 服务仅预留，不运行。上游版本 v1.1.3-0.20261122145328-3c48a6bb2394。

## Docker Compose

1. 复制根目录 .env.example 为 .env，填写不同的 MUSIC_GO_TOKEN、MUSIC_ADMIN_TOKEN（至少 16 位随机字符）和 COOKIE_ENCRYPTION_KEY（64 位十六进制；已有数据库沿用原密钥）。
2. docker compose up -d --build
3. http://127.0.0.1:3200/ 进入 Admin，接口文档页面可试调 GET/POST 音乐 API。

只发布 Node 3200，默认绑定 127.0.0.1；Go 内部地址 http://music-go:3201。需要远程访问时设置 MUSIC_SERVICE_BIND，并通过可信网关鉴权，尤其 /api/v1/admin 不可直接暴露公网。数据库保存在 music-data 命名卷。不要随意 docker compose down -v。

独立升级 Go：docker compose up -d --build --no-deps music-go

## 本地开发
Go 1.25+、Node 22+。分别启动：
- 在 music-engine 目录设置 MUSIC_GO_TOKEN，go run .（默认 127.0.0.1:3201）。
- 复制 server/.env.example 到 server/.env（若已有则只补配置），MUSIC_GO_TOKEN 与 Go 相同，MUSIC_GO_URL=http://127.0.0.1:3201；npm run dev --prefix server。
- npm run dev --prefix admin（5200）。
- 不要把真实 .env、凭据、数据库或构建产物提交 Git。

## 接口与验证
- /api/v1/lib/platform/list：平台和支持动作。
- /api/v1/lib/**：直连原生业务；/api/v1/proxy/lib/**：受控托管凭据代理。
- 接口目录 server/api-docs/index.md，模型约定 server/api-docs/client/music-lib/README.md。
- Go 引擎离线时音乐接口 503，NodeBase 管理和健康接口仍可用。
- go test ./...（music-engine）；npm run smoke --prefix server；npm run typecheck --prefix admin。
- Go 运行时可设置 MUSIC_GO_URL、MUSIC_GO_TOKEN，再运行 node server/scripts/go-live-smoke.cjs（先编译 server）。

仅使用获授权的音乐内容和平台功能。平台实际可用性依赖网络、账号与上游；Apple/Spotify 试听限制保留，汽水实验扫码不开放，受保护的密钥及解密操作不提供公共 API。

## 上游授权
music-lib: https://github.com/guohuiyuan/music-lib/tree/3c48a6bb23944ee12c2ae286a68cb8ce44e768c7 ，AGPL-3.0；Go Bridge 使用原生库，许可证见 music-engine/LICENSE.upstream。对外部署或分发前须按适用许可提供对应源代码和声明，HTTP 隔离本身不解除许可义务。