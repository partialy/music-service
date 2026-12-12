# music-service Docker Compose 手动部署指南

适用于 Linux Docker 服务器，包含 Server、Go、KG、WY、KG Lite、QQ Python 六个容器服务，以及宿主机独立托管的 `web-admin` 静态前端。以下示例使用服务器 192.168.9.18、SSH 端口 22、部署目录 /opt/music-service，首次部署前确认端口和目录未被其他项目使用。

## 1. 服务架构

| 服务/产物 | 运行位置 | 端口 | 用途 |
| --- | --- | --- | --- |
| web-admin | 宿主机 Nginx/Web 服务 | 80 / 443（示例） | 已打包 Admin 静态页面，反代 `/api/v1/` 与 `/upstream-docs/` 到 Docker Server |
| music-service | Docker 容器 | 127.0.0.1:3200 | NodeBase Server、统一 API、原版文档代理、日志 |
| music-go | Docker 容器 | 不映射 | music-lib Go 引擎（13 个音源） |
| music-kg | Docker 容器 | 不映射 | KuGouMusicApi 1.6.3 |
| music-wy | Docker 容器 | 不映射 | NeteaseCloudMusicApi 4.34.1 |
| music-kg-lite | Docker 容器 | 不映射 | KuGouMusicApi 1.6.3（platform=lite） |
| music-qq | Docker 容器 | 不映射（内部3205） | QQMusicApi Python 0.9.0 |

`web-admin` 不再合并进 `music-service` Docker 镜像，由宿主机直接托管并反向代理到 `music-service`（3200），5200 仅为本地开发端口。五个引擎通过 Docker 内部网络访问，不需要映射到宿主机。

## 2. 准备环境

服务器需要 Docker Engine、Docker Compose V2、tar、openssl、curl，且能够访问基础镜像仓库、npm/pnpm、uv/Python 依赖源。建议首次构建预留至少 4 GB 内存和 10 GB 可用磁盘（经验建议，并非硬性要求）。服务器不需要安装 Node.js、Go、MySQL 或 Redis。

登录 Linux 后执行：

```bash
docker version
docker compose version
uname -m
df -h /opt
free -h
ss -lntp | grep ':3200 ' || true
docker ps --format '{{.Names}} {{.Ports}}'
```

如 3200 已被占用，请参照第 6 节修改宿主机端口，不要停止其他项目。

## 3. Windows 一键打包并上传

### 3.1 Windows 一键打包（PowerShell）

在本机项目根目录执行：

```powershell
Set-Location 'E:\Projects\GIt\music-service'
.\scripts\pack-docker.ps1
```

也可以直接执行 `node scripts/pack-docker.mjs`（支持 `--skip-build` 跳过前端重新编译、`--install` 强制重装前端依赖）。

脚本会自动构建 `admin` 并输出到 `E:\Projects\GIt\music-service\release\docker`，包含：
- `web-admin/`：已打包的 Admin 静态页面（由原 `admin` 拆分并预编译，不再打入 Docker）
- `server/`、`music-engine/`、`music-kg/`、`music-wy/`、`music-qq/`、`upstream-sources/`
- `compose.yaml`、`Dockerfile`、`.dockerignore`、`.env.example`、`nginx.conf.example`、`部署说明.md`

将整个 `release/docker` 目录通过 SFTP/SCP 上传到服务器 `/opt/music-service`（保留隐藏文件 `.env.example`、`.dockerignore`）。

Proxy-assisted deployment: see [PROXY-DEPLOY.md](deploy/PROXY-DEPLOY.md) in the source repository, or PROXY-DEPLOY.md in the release directory. The release contains dockerStart.sh.

### 3.2 Linux 校验

首次部署使用空目录，避免覆盖其他项目。上传后执行校验：

```bash
cd /opt/music-service
ls -la
cd upstream-sources
sha256sum -c SHA256SUMS
cd ..
```

目录中应包含 `compose.yaml`、`Dockerfile`、`.env.example`、`nginx.conf.example`、`web-admin/`、`server/`、`music-engine/`、`music-kg/`、`music-wy/`、`music-qq/`、`upstream-sources/`。全部源码校验应为 OK。

## 4. 创建生产环境配置

进入项目目录后执行以下命令。仅首次部署且不存在 .env 时生成密钥，后续升级必须保留原文件。

```bash
cd /opt/music-service

if [ ! -e .env ]; then
  (
    umask 077
    cat > .env <<EOF
MUSIC_SERVICE_BIND=192.168.9.18
MUSIC_GO_TOKEN=$(openssl rand -hex 32)
MUSIC_ADMIN_TOKEN=$(openssl rand -hex 32)
COOKIE_ENCRYPTION_KEY=$(openssl rand -hex 32)
MUSIC_GO_TIMEOUT_MS=30000
MUSIC_GO_MAX_CONCURRENT=16
MUSIC_GO_MAX_RESPONSE_BYTES=33554432
MUSIC_KG_TIMEOUT_MS=30000
MUSIC_KG_LITE_TIMEOUT_MS=30000
MUSIC_WY_TIMEOUT_MS=30000
EOF
  )
fi

chmod 600 .env
```

| 变量 | 说明 |
| --- | --- |
| MUSIC_SERVICE_BIND | 宿主机绑定地址；宿主机反代访问保持 `127.0.0.1`，需要直连容器端口时设为 LAN/ZeroTier IP |
| PORT | Node 监听端口、Docker 映射端口和 Nacos 实例端口，默认 3200 |
| TRUSTED_PROXIES | 宿主机 HTTPS 反向代理时建议设为 `loopback,linklocal,uniquelocal`，便于识别 `X-Forwarded-Proto`，使会话 Cookie 带上 `Secure` |
| REG_TO_NACOS | 是否启用 Nacos 服务注册，默认 false。启用前填写部署根目录的 `nacos-config.json` |
| MUSIC_GO_TOKEN | Go 内部 HTTP 调用密钥，至少 16 字符 |
| MUSIC_ADMIN_TOKEN | 受保护的音乐管理操作密钥，至少 16 字符，不等于全站 Admin 登录密码 |
| COOKIE_ENCRYPTION_KEY | Cookie 加密密钥，必须为 64 位十六进制字符 |
| MUSIC_GO_TIMEOUT_MS | Go 请求超时（毫秒） |
| MUSIC_GO_MAX_CONCURRENT | Go 最大并发数 |
| MUSIC_GO_MAX_RESPONSE_BYTES | 引擎响应大小上限，默认 32 MiB；JS 网关也复用此限制 |
| MUSIC_KG_TIMEOUT_MS / MUSIC_KG_LITE_TIMEOUT_MS / MUSIC_WY_TIMEOUT_MS | JS 引擎超时（毫秒） |

注意：COOKIE_ENCRYPTION_KEY 更换后旧数据库中的加密 Cookie 将无法正常读取。备份 .env 时应安全保管，不得提交 Git 或向外公开。容器内部引擎地址由 compose.yaml 自动配置，无需另行填写。

**安全边界：** 当前 Admin 并非全站登录鉴权保护，MUSIC_ADMIN_TOKEN 不能替代网关认证。服务端不校验管理端跨域来源，也不强制 HTTPS 登录（会话 Cookie 的 `Secure` 仅在实际 HTTPS 请求下设置），边界防护由宿主机网关负责。仅在可信局域网试用，确保路由器没有端口转发、宿主机防火墙仅允许可信客户端。若需公网访问，应先配置可信 HTTPS 反向代理和访问认证，并限制管理端及托管代理接口。

首次直接使用 Compose 前，执行 `cp -n nacos-config.example.json nacos-config.json`。使用 `dockerStart.sh` 时，脚本会在根目录配置缺失时优先复制旧的 `server/nacos-config.json`，其次使用模板。根目录的配置需对容器的 `node` 用户可读。修改配置后，可通过 `docker compose -p music-service up -d --force-recreate --no-deps music-service` 重新加载。

## 5. 构建和启动

在部署目录中执行：

```bash
cd /opt/music-service
docker compose -p music-service config --quiet
docker compose -p music-service build
docker compose -p music-service up -d
docker compose -p music-service ps
```

也可以合并为：

```bash
docker compose -p music-service up -d --build
```

首次构建需要下载基础镜像、JS 第三方依赖、pnpm 和系统依赖。三个音乐上游本体从 upstream-sources/ 本地归档构建，不再依赖原 GitHub 仓库或 WY npm 发布包。Go 模块也使用本地文件代理。

预期五个容器均处于运行状态，健康检查最终显示 healthy。初次启动可能短暂处于 starting 状态。

## 6. 宿主机托管 web-admin、反代与验收

宿主机使用 Nginx 托管 `web-admin/` 静态文件，并将 `/api/v1/` 与 `/upstream-docs/` 反向代理到 Docker `music-service`（参考 `nginx.conf.example`）：
- `root /opt/music-service/web-admin;`
- `location /` 使用 `try_files $uri $uri/ /index.html;`（不要代理 `/api-docs`，它是前端路由）
- `location /api/v1/` 与 `location /upstream-docs/` 均反代至 `http://127.0.0.1:3200`，并传递 `Host $http_host` 与 `X-Forwarded-Proto $scheme`

配置完成后执行 `nginx -t && systemctl reload nginx`。

| 页面 | 地址（宿主机反代入口） |
| --- | --- |
| Admin | http://192.168.9.18/ |
| 统一接口文档 | http://192.168.9.18/api-docs |
| 原版接口文档 | http://192.168.9.18/upstream-api-docs |
| KG 原版文档 | http://192.168.9.18/upstream-docs/kg/docs/ |
| WY 原版文档 | http://192.168.9.18/upstream-docs/wy/docs/ |
| KG Lite 原版文档 | http://192.168.9.18/upstream-docs/kg-lite/docs/ |

在服务器执行以下检查（`BASE` 可先测 Docker 本机 `http://127.0.0.1:3200`，再测宿主机反代入口 `http://192.168.9.18`）：

```bash
BASE=http://192.168.9.18
curl -fsS "$BASE/api/v1/health"
curl -fsS "$BASE/api/v1/lib/platform/list"
curl -fsS "$BASE/api/v1/admin/music/engine/kg"
curl -fsS "$BASE/api/v1/admin/music/engine/kg-lite"
curl -fsS "$BASE/api/v1/admin/music/engine/wy"

curl -fsS "$BASE/api/v1/kg/search/hot"
curl -fsS "$BASE/api/v1/kg-lite/search/hot"
curl -fsS "$BASE/api/v1/wy/search/hot"

curl -fsS -o /dev/null -w 'KG docs HTTP %{http_code}\n' "$BASE/upstream-docs/kg/docs/"
curl -fsS -o /dev/null -w 'WY docs HTTP %{http_code}\n' "$BASE/upstream-docs/wy/docs/"
```

检查标准：主服务 health 返回成功；Go 平台列表包含 13 个音源；KG/KG Lite/WY 引擎状态 available=true；三个热搜接口 HTTP 成功且原生业务状态正常（KG/KG Lite 顶层 status=1、WY 顶层 code=200）；文档入口返回 HTTP 200。最后使用浏览器打开 Admin，检查原版文档的 iframe 能否加载正文。

如果 3200 已被占用，可在根目录 `.env` 设置 `PORT=13200`，再执行 `docker compose -p music-service up -d music-service`。对外访问、容器监听和 Nacos 注册均使用 13200。Go、酷狗、酷狗概念版和网易引擎继续使用各自的内部端口。

## 7. 日常运维

```bash
cd /opt/music-service
docker compose -p music-service ps
docker compose -p music-service logs --tail=100
docker compose -p music-service logs -f music-service
docker compose -p music-service logs --tail=100 music-go music-kg music-wy music-kg-lite

docker compose -p music-service restart music-service
docker compose -p music-service restart music-wy

# 停止（保留数据卷）
docker compose -p music-service stop

# 恢复
docker compose -p music-service up -d

# 移除容器与网络，保留数据卷
docker compose -p music-service down
```

不要使用 docker compose down -v，除非明确需要删除全部业务数据。不要为本项目清理其他项目容器、镜像和数据卷。

## 8. 数据备份与版本更新

SQLite 数据位于主容器 /app/data，使用 Compose 命名卷 music-data（固定项目名下实际通常为 music-service_music-data）。更新前备份数据、`.env` 和 `nacos-config.json`。首次从旧版升级时，在替换 `server/` 之前，先在旧部署目录执行 `cp -n server/nacos-config.json nacos-config.json`。后续升级保留部署目录的实际配置，发布包只上传模板。下面为短暂停机的一致性备份方法：

```bash
cd /opt/music-service
umask 077
BACKUP="/opt/music-service-backups/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP/data"
cp .env "$BACKUP/.env"
if [ -f nacos-config.json ]; then cp nacos-config.json "$BACKUP/"; fi
CID=$(docker compose -p music-service ps -q music-service)
# 必须先确认 CID 非空
test -n "$CID" || exit 1
docker compose -p music-service stop music-service
docker cp "$CID:/app/data/." "$BACKUP/data/"
docker compose -p music-service up -d music-service
```

确认备份成功后再升级。若复制失败，应先恢复主服务并检查备份，不要继续升级。备份目录包含敏感数据，应限制权限并额外保存到安全位置。

推荐将新版本源码解压到独立版本目录（例如 /opt/music-service-releases/<revision>），从旧部署复制 `.env` 和 `nacos-config.json`，校验源码后使用相同的 Compose 项目名：

```bash
# 将 NEW 改为已解压的实际新版本路径
NEW=/opt/music-service-releases/NEW_REVISION
cp /opt/music-service/.env "$NEW/.env"
cp -n /opt/music-service/nacos-config.json "$NEW/nacos-config.json"
chmod 600 "$NEW/.env"
cd "$NEW"
(cd upstream-sources && sha256sum -c SHA256SUMS)
docker compose -p music-service config --quiet
docker compose -p music-service build
docker compose -p music-service up -d
docker compose -p music-service ps
```

固定 -p music-service 可复用原来的命名卷与容器项目，升级后在新版本目录执行运维命令。保留上一版本源码和备份。若要回退，回到上一版本目录重新构建/启动；数据库结构不兼容时，需先用升级前备份恢复，不能保证仅回滚镜像即可恢复旧数据库。

单独升级一个引擎时，在当前版本目录运行：

```bash
docker compose -p music-service up -d --build --no-deps music-go
docker compose -p music-service up -d --build --no-deps music-kg
docker compose -p music-service up -d --build --no-deps music-kg-lite
docker compose -p music-service up -d --build --no-deps music-wy
```

仅更新 Node 服务端时使用（更新 `web-admin` 仅需替换宿主机静态目录）：

```bash
docker compose -p music-service up -d --build --no-deps music-service
```

## 9. 常见问题

| 现象 | 排查方式 |
| --- | --- |
| Compose 配置报缺少变量 | 检查根目录 .env 是否存在，三项密钥是否按要求生成；执行 config --quiet |
| 浏览器无法访问 | 检查宿主机绑定 IP、3200 是否占用、防火墙、局域网连通性及容器状态 |
| 主服务正常，某音源返回 503 | 检查对应容器日志、健康状态及内部网络；托管代理还需检查专属 Cookie 是否配置 |
| Go 构建失败 | 检查 upstream-sources/go/ 归档、SHA256 与 go.sum；不需要重新下载 music-lib |
| KG/WY 构建卡在依赖安装 | 检查服务器镜像仓库、npm/pnpm 依赖源网络和 DNS；本地源码备份不含 JS 全部传递依赖 |
| 原版文档打不开 | 确认 KG/KG Lite/WY 容器健康、/upstream-docs 路径可访问；文档正文依赖运行中的对应引擎，Docsify 核心资源已本地化 |
| 热搜、搜索等上游失败 | 检查引擎到对应音乐平台的网络、上游业务状态与账号权限，不等于 Docker 部署失败 |
| Cookie 无法解密 | 核对是否误更换 COOKIE_ENCRYPTION_KEY，恢复原密钥 |

部署不保证上游平台业务永久可用。源码备份和升级方法见 upstream-sources/README.md，许可证及授权要求见 README.md。

## 10. 最短部署流程

本机运行 `.\scripts\pack-docker.ps1` 生成 `release/docker`，上传至 `/opt/music-service`，按第 4 节生成 `.env`，然后：

```bash
cd /opt/music-service
docker compose -p music-service config --quiet
docker compose -p music-service up -d --build
docker compose -p music-service ps
```

宿主机按 `nginx.conf.example` 配置托管 `/opt/music-service/web-admin` 并反代 `/api/v1/`、`/upstream-docs/` 到 `127.0.0.1:3200`，浏览器访问宿主机入口（如 `http://192.168.9.18/`）。

本指南依据当前仓库配置编写，服务器 192.168.9.18 的实际端口、环境和 Docker 部署状态仍需手动确认。

## 11. 已有部署增加 KG Lite

上传并解压本版本源码、沿用原 .env 和 Compose 项目名，然后：

```bash
docker compose -p music-service config --quiet
docker compose -p music-service up -d --build music-service music-kg-lite
docker compose -p music-service ps
```

普通 KG 不需修改 platform，也无需复制源码。两个服务共享原版 Dockerfile 和归档，概念版容器使用 platform=lite、内部端口 3204。Admin 的 Cookie 平台选酷狗，适配器选 kg-lite 单独配置，原版文档选择酷狗概念版。

## 12. JS 通用代理更新

KG、WY、KG Lite 普通业务请求按原版路径转发，托管模式优先使用调用者 Cookie；服务器托管账号仅用于已确认的只读操作。业务响应体及 HTTP 状态原样透传，多条 Set-Cookie 在直连模式下保留并映射路径，proxy 不返回。参见 server/api-docs/client/music-js/README.md。

从旧版更新（沿用 .env 和同一 Compose 项目名）时，需要重建主服务及 WY（WY 启动脚本也有安全边界改动）：

    docker compose -p music-service up -d --build music-service music-wy

KG、KG Lite 镜像本体不需修改。

Cookie 配置及 Go 响应 Cookie 更新需要重建主服务与 Go 服务（沿用 .env）：

    docker compose -p music-service up -d --build music-service music-go

## QQ Python 子服务增量部署

保留现有 .env 和 music-data；新增 music-qq-device 命名卷保存设备状态，不发布 3205。宿主机反代按 nginx.conf.example 增加 /qq/**（/api/v1/ 和 /proxy/** 已覆盖）。上传完整发布目录后仅重建 QQ 与网关：

    docker compose -p music-service config --quiet
    docker compose -p music-service up -d --build --no-deps music-qq music-service
    docker compose -p music-service ps
    docker compose -p music-service logs --tail=100 music-qq music-service
    curl -fsS http://127.0.0.1:3200/qq/openapi.json
    curl -fsS http://127.0.0.1:3200/api/v1/admin/music/engine/qq

同步 web-admin/ 与宿主机 Nginx，验证原版接口文档 QQ 选项及服务状态。Pisa Music 使用原有签名网关的 /music-service/qq/**，显式本人 Cookie；不复制贡献凭据到 music-service 托管配置。Linux 构建及生产网关联调仍需实际验收，不能用本地 Windows 运行代替。回滚使用旧网关镜像，保留数据库和卷，原 Go QQ 不受影响。

## ACR image deployment

For prebuilt images use compose.acr.yaml instead of compose.yaml. See ACR-DEPLOY.md in the release directory or deploy/ACR-DEPLOY.md in the source repository. Preserve the same Compose project name, .env, Nacos configuration and data volumes.
