# GitHub Actions / 阿里云 ACR 成品镜像发布

## 1. 一次性配置

在阿里云容器镜像服务（ACR）创建一个仅用于本项目的镜像仓库，例如
`registry.cn-hangzhou.aliyuncs.com/<namespace>/music-service`。
所有后端镜像均推送到这个仓库，通过 Tag 区分；不使用 MySite 的镜像仓库。

将 music-service 推送到独立的 GitHub 仓库。在该仓库 Settings → Environments
创建 `build`，添加以下 Environment variables and secrets（与 MySite 命名一致）：

| Name | 内容 |
| --- | --- |
| ACR_REGISTRY (Variable) | ACR 公网 Registry 主机名，不含协议、路径 |
| ACR_NAMESPACE (Variable) | 阿里云命名空间 |
| ACR_RPO_NAME (Variable) | 本项目独立镜像仓库名，如 music-service |
| ACR_USERNAME (Secret) | 有该仓库推送权限的账号 |
| ACR_PASSWORD (Secret) | ACR 登录密码或访问凭据 |

不要将真实凭据放入 Git、.env.example 或发布包。GitHub 托管 runner 需要公网可达的 Registry。
私有仓库部署端需要有拉取权限，建议单独使用只读凭据。

## 2. 发布策略

流水线：`.github/workflows/docker-acr.yml`，使用 Linux AMD64。
同一个 Runner 依次构建全部所选镜像，各镜像独立缓存；QQ 镜像在推送前运行补丁回归测试。
全部构建和测试通过后才统一登录 ACR，正常仅登录一次。登录和每个 Tag 推送最多重试三次；先推 SHA/版本 Tag，再推 latest。多 Tag 推送不是原子事务，部分推送成功仍有可能。五套镜像对应六个容器：

| 服务 | latest Tag | 版本 Tag 示例 |
| --- | --- | --- |
| music-service | server-latest | server-v1.0.0 |
| music-go | go-latest | go-v1.0.0 |
| music-kg / music-kg-lite | kg-latest | kg-v1.0.0 |
| music-wy | wy-latest | wy-v1.0.0 |
| music-qq | qq-latest | qq-v1.0.0 |

- main 分支推送：按变更路径选择镜像，发布服务-latest 和服务-sha-完整提交SHA。
  公共构建配置或校验清单变化时构建全部；第一次推送也构建全部。自动构建以最近一次成功的 main 推送流水线为比较基线，补齐此前失败或排队合并期间的变化。
- Actions → Build and Push Music Service Images → Run workflow：选择 all 或单个服务，
  可填写 v1.0.0 等版本号；main 上手动执行同时更新 latest。
- Git 标签 v1.0.0 构建全部，qq-v1.0.0 等服务前缀标签只构建对应镜像。
  标签发布生成版本和 SHA 标签，不自动覆盖 main 的 latest，避免回滚构建污染滚动版本。
- Admin 仍是宿主机独立托管的静态站点，不增加容器镜像。通过原打包脚本生成 web-admin。

## 3. 服务器只拉取成品镜像

后端最小部署需要 compose.acr.yaml、.env 和 nacos-config.json（即使未启用 Nacos，当前 Compose 也要求挂载文件存在；首次部署可复制模板）。如需 Admin，再额外部署 web-admin 和 Nginx 配置。
在原部署目录保留 .env、nacos-config.json 与现有数据卷。首次部署时按 DEPLOYMENT.md 配置密钥。

在 .env 中增加（替换为实际镜像仓库地址）：

    ACR_IMAGE=registry.cn-hangzhou.aliyuncs.com/your-namespace/music-service

私有镜像仓库首次拉取：

    docker login registry.cn-hangzhou.aliyuncs.com

使用与原部署一致的 Compose 项目名（默认 music-service）：

    docker compose -p music-service -f compose.acr.yaml config --quiet
    docker compose -p music-service -f compose.acr.yaml pull
    docker compose -p music-service -f compose.acr.yaml up -d --no-build --pull never
    docker compose -p music-service -f compose.acr.yaml ps

仅更新 QQ：

    docker compose -p music-service -f compose.acr.yaml pull music-qq
    docker compose -p music-service -f compose.acr.yaml up -d --no-build --pull never --no-deps music-qq

指定或回滚 QQ 版本：在 .env 中设置 QQ_TAG=qq-v1.0.0（或已发布的 qq-sha-...），
再执行上述 QQ 增量更新命令。其他镜像分别使用 SERVER_TAG、GO_TAG、KG_TAG、WY_TAG。
KG 与 KG Lite 使用同一 KG_TAG；升级 KG 时应同时 pull/up 两个服务。
默认各服务使用其 latest Tag，不存在全局 latest 镜像。

compose.acr.yaml 不含 build，原 compose.yaml 与 dockerStart.sh 本地构建流程继续保留。
不要执行 down -v。切换部署方式时必须保持原项目名和部署目录，以复用现有数据卷与配置。
