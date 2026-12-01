# HTTPS 代理部署

将完整 release/docker 上传至 Linux 服务器，保留原有 .env 和数据卷。首次部署请先复制 .env.example 为 .env 并配置。

```sh
sh dockerStart.sh
sh dockerStart.sh -pass='你的密码'
sh dockerStart.sh -pass='你的密码' --yes
sh dockerStart.sh --build-only
```

要求：root、systemd 管理的 Docker Engine 23+（支持 daemon proxies 和 dockerd --validate）、支持 --builder 和 build entitlements 的 Docker Compose（2.27.1+）、Python 3、curl、sha256sum、flock。使用本机 default Docker context。

默认项目名 music-service，其他已有项目通过 -project=原项目名 指定，避免创建新的数据卷。HTTPS 为 https://proxy.us.yixivip.top:63381，用户名 admin。推荐不传 -pass，交互输入隐藏密码；命令行参数可能暴露于 shell 历史及进程列表。

直接使用带认证的 HTTPS 代理，无需 Python 转发服务。密码会经 URL 编码，临时写入权限 0600 的 daemon.json 和 /run 配置，构建结束后恢复原配置并清理。CLI 和构建步骤通过环境变量使用代理，不需要 host 网络。异常断电或 SIGKILL 可能导致临时凭据残留，需手动恢复。默认构建后部署，--build-only 仅构建。

重要：Docker 需要重启两次，可能影响其他服务。默认询问，--yes 表示明确同意。备份保存在 /etc/docker/daemon.json.music-service-backup.*。捕获的异常和信号会尝试恢复；SIGKILL、断电、重启失败、并发修改 daemon.json 时可能需要手工恢复并重启。不会覆盖 .env、删除数据卷或执行 prune/down。web-admin 仍由宿主机 Nginx/Caddy 托管。

代理是否可用、密码及真实构建结果需服务器实际验证。脚本不做自动直连回退。

HTTPS proxy TLS verification is enabled. The certificate for proxy.us.yixivip.top must be trusted by the host and build tools. No insecure TLS fallback is enabled.
