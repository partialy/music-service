# HTTPS 代理部署

将完整 release/docker 上传至 Linux 服务器，保留原有 `.env`、`nacos-config.json` 和数据卷。首次部署请先复制 .env.example 为 .env 并配置。从旧版本升级时，在替换 server/ 前先执行 `cp -n server/nacos-config.json nacos-config.json`。脚本在根目录配置缺失时优先复制旧文件，其次使用模板。

```sh
sh dockerStart.sh
sh dockerStart.sh -pass='你的密码'
sh dockerStart.sh -pass='你的密码' --yes
sh dockerStart.sh --build-only
```

要求：root、systemd 管理的 Docker Engine 23+（支持 daemon proxies 和 dockerd --validate）、支持 --builder 和 build entitlements 的 Docker Compose（2.27.1+）、Python 3、curl、sha256sum、flock。使用本机 default Docker context。

默认项目名 music-service，其他已有项目通过 -project=原项目名 指定，避免创建新的数据卷。代理配置从脚本同目录 proxy-config.json 读取，不再硬编码地址。首次缺失自动从 proxy-config.example.json 创建，不覆盖已有配置。

直接使用带认证的 HTTPS 代理，无需 Python 转发服务。密码会经 URL 编码，临时写入权限 0600 的 daemon.json 和 /run 配置，构建结束后恢复原配置并清理。CLI 和构建步骤通过环境变量使用代理，不需要 host 网络。异常断电或 SIGKILL 可能导致临时凭据残留，需手动恢复。默认构建后部署，--build-only 仅构建。

重要：Docker 需要重启两次，可能影响其他服务。默认询问，--yes 表示明确同意。备份保存在 /etc/docker/daemon.json.music-service-backup.*。捕获的异常和信号会尝试恢复；SIGKILL、断电、重启失败、并发修改 daemon.json 时可能需要手工恢复并重启。不会覆盖 .env、删除数据卷或执行 prune/down。web-admin 仍由宿主机 Nginx/Caddy 托管。

代理是否可用、密码及真实构建结果需服务器实际验证。脚本不做自动直连回退。

HTTPS proxy TLS verification is enabled. The certificate for the configured proxy host must be trusted by the host and build tools. No insecure TLS fallback is enabled.

## QQ 增量更新（推荐已部署实例）

上传本次完整发布包，保留服务器 .env、原 Compose 项目名及数据卷，再执行：

    sh dockerStart.sh --qq

仅通过 HTTPS 代理构建 music-qq（包括 GHCR uv、PyPI、apt）和 music-service（npm）。构建成功、恢复 daemon 配置后才使用 --no-deps 更新这两个容器，不主动重建其他音源。使用 --qq --build-only 可先构建、不更新容器；--yes 跳过 Docker 重启确认。注意 Docker daemon 两次重启仍可能影响所有容器，不等于完全无中断。

构建代理不作为运行期音乐请求代理，脚本不将其写入项目 .env 或 Compose 环境。完整发布包必须包含补丁目录；Admin 静态 web-admin 按原部署方式同步。新版构建失败不会执行 compose up；实际代理认证、镜像下载、Linux 构建仍需在目标服务器验证。

更新后检查：
    docker compose -p music-service ps
    curl -fsS http://127.0.0.1:3200/qq/openapi.json
    curl -fsS http://127.0.0.1:3200/api/v1/admin/music/engine/qq

## 独立代理配置

首次运行会创建同目录 proxy-config.json，也可自行复制模板：

    cp -n proxy-config.example.json proxy-config.json
    chmod 600 proxy-config.json

格式：
    {
      "url": "https://proxy.us.yixivip.top:63381",
      "username": "admin",
      "password": ""
    }

只支持带显式端口的 HTTPS 代理地址，不在 URL 中写用户名密码。密码优先级：-pass 参数 > JSON password > 隐藏交互输入；建议留空交互输入，或在服务器本地保存并设置 600 权限。密码非空且文件可被其他用户读取时拒绝执行。校验：sh dockerStart.sh --check-config（不需要 Docker、不输出密码）。更新脚本时只上传新脚本和模板，务必排除实际 proxy-config.json；打包不会从 deploy 复制真实配置，保留 release/docker 已有本地配置。不要把实际配置打进公开压缩包或提交 Git。
