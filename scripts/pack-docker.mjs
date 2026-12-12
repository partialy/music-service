import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT_DIR, 'release', 'docker');
const NACOS_CONFIG = 'nacos-config.json';
const NACOS_EXAMPLE = 'nacos-config.example.json';
const ADMIN_DIR = path.join(ROOT_DIR, 'admin');
const ADMIN_DIST_DIR = path.join(ADMIN_DIR, 'dist');

const LF_FILES = new Set([
  'Dockerfile',
  '.dockerignore',
  '.env.example',
  'compose.yaml',
  'nginx.conf.example',
  'SHA256SUMS',
  '.gitattributes',
  '部署说明.md',
]);

const LF_EXTENSIONS = new Set(['.sh', '.patch']);

function parseArgs(argv) {
  return {
    skipBuild: argv.includes('--skip-build'),
    forceInstall: argv.includes('--install'),
  };
}

function runNpm(args, cwd) {
  const result = spawnSync('npm', args, {
    cwd,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  if (result.status !== 0) {
    throw new Error(`执行 npm ${args.join(' ')} 失败（退出码 ${result.status ?? 'unknown'}）`);
  }
}

function getGitRevision() {
  try {
    const rev = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    }).trim();
    const status = execFileSync('git', ['status', '--short'], {
      cwd: ROOT_DIR,
      encoding: 'utf8',
    }).trim();
    return status ? `${rev}（含本地未提交改动）` : rev;
  } catch {
    return 'unknown';
  }
}

function ensureSafeOutputDir(targetDir) {
  const relative = path.relative(ROOT_DIR, targetDir);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`输出目录不在工作区内，已拒绝清理：${targetDir}`);
  }
}

function shouldNormalizeLf(fileName) {
  return LF_FILES.has(fileName) || LF_EXTENSIONS.has(path.extname(fileName).toLowerCase());
}

function copyFileNormalized(srcPath, destPath) {
  fs.mkdirSync(path.dirname(destPath), { recursive: true });
  const fileName = path.basename(destPath);
  if (shouldNormalizeLf(fileName)) {
    const raw = fs.readFileSync(srcPath, 'utf8').replace(/\r\n/g, '\n');
    fs.writeFileSync(destPath, raw, 'utf8');
    return;
  }
  fs.copyFileSync(srcPath, destPath);
}

function copyDirectory(srcDir, destDir, shouldExclude) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (shouldExclude && shouldExclude(entry, srcPath)) continue;
    if (entry.isDirectory()) {
      copyDirectory(srcPath, destPath, shouldExclude);
    } else if (entry.isFile()) {
      copyFileNormalized(srcPath, destPath);
    }
  }
}

function verifyUpstreamSha256(upstreamDir) {
  const sumsPath = path.join(upstreamDir, 'SHA256SUMS');
  const lines = fs.readFileSync(sumsPath, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    const match = /^([a-fA-F0-9]{64})\s+(.+)$/.exec(line);
    if (!match) {
      throw new Error(`SHA256SUMS 格式无效：${line}`);
    }
    const [, expectedHash, relPath] = match;
    const filePath = path.join(upstreamDir, relPath);
    if (!fs.existsSync(filePath)) {
      throw new Error(`缺少上游归档文件：${relPath}`);
    }
    const actualHash = createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
    if (actualHash.toLowerCase() !== expectedHash.toLowerCase()) {
      throw new Error(`SHA256 校验失败：${relPath}`);
    }
  }
  return lines.length;
}

function buildDeployReadme(revision) {
  return `# music-service Docker 与宿主机 Admin 部署说明

本目录由打包脚本从版本 \`${revision}\` 生成。

- **Docker 服务**：仅包含后端 \`music-service\`（Node API、\`/upstream-docs\`）与 \`music-go\`、\`music-kg\`、\`music-kg-lite\`、\`music-wy\`、\`music-qq\` 五个音乐引擎，**不再打包前端静态页**。
- **宿主机静态托管**：\`web-admin/\` 为已编译的 Admin 前端静态产物，直接由宿主机 Nginx / Caddy 等 Web 服务托管，并将 \`/api/v1/\` 与 \`/upstream-docs/\` 反向代理到 Docker \`music-service\`（默认 \`127.0.0.1:3200\`）。

## 1. 上传目录

将整个 \`docker\` 目录上传到 Linux 服务器（例如 \`/opt/music-service\`）。复制时一并保留 \`.env.example\`、\`.dockerignore\` 等隐藏文件。

## 2. 配置环境变量和 Nacos

首次部署从模板创建 \`.env\`。已有部署沿用原来的 \`.env\` 和 \`COOKIE_ENCRYPTION_KEY\`，再补齐新增变量。

\`\`\`sh
cp -n .env.example .env
\`\`\`

编辑根目录 \`.env\`：

- \`MUSIC_GO_TOKEN\`：填写至少 16 位随机字符，与 Go 引擎共享内部鉴权。
- \`COOKIE_ENCRYPTION_KEY\`：64 位十六进制字符（可运行 \`openssl rand -hex 32\` 生成）。
- \`ADMIN_EMBED_ALLOW_ORIGINS\`：允许通过 iframe 内嵌管理面板与调用 \`/api/v1/admin/*\` 的父级 Origin 数组（如 \`["https://admin.example.com"]\`）。
- \`MUSIC_SERVICE_BIND\`：仅由宿主机 Nginx 反代时保持 \`127.0.0.1\`；如需局域网 / ZeroTier 直连 \`3200\` 端口再改为对应网卡 IP。
- \`TRUSTED_PROXIES\`：宿主机使用 HTTPS 反代时建议填写 \`loopback,linklocal,uniquelocal\`，以便后端识别 \`X-Forwarded-Proto\`。

Nacos 读取部署根目录的 \`nacos-config.json\`，容器以只读方式挂载。首次部署可执行 \`cp -n nacos-config.example.json nacos-config.json\`，直接使用 Compose 前需完成此步。启用注册前填写服务名、Nacos 地址和实例 IP，并在 \`.env\` 设置 \`REG_TO_NACOS=true\`。

从旧版本升级时，先执行 \`cp -n server/nacos-config.json nacos-config.json\` 再替换 \`server/\`。使用 \`dockerStart.sh\` 时，根目录文件缺失会优先复制旧配置，再尝试使用模板。升级包只需上传模板，部署目录保留自己的 \`nacos-config.json\`。

## 3. 构建与启动 Docker 后端

已有部署请沿用原 Compose 项目名（以 \`music-service\` 为例），以便复用 \`music-data\` 数据卷：

\`\`\`sh
(cd upstream-sources && sha256sum -c SHA256SUMS)
docker compose -p music-service config --quiet
docker compose -p music-service up -d --build
docker compose -p music-service ps
\`\`\`

## 4. 宿主机托管 web-admin 并反代到 Docker Server

参考当前目录下的 [nginx.conf.example](nginx.conf.example)：

1. 将 \`web-admin/\` 放在宿主机站点目录（例如 \`/opt/music-service/web-admin\`）。
2. 在宿主机 Nginx 配置：
   - \`root /opt/music-service/web-admin;\`
   - \`location /\` 使用 \`try_files $uri $uri/ /index.html;\` 支持前端路由。
   - \`location /api/v1/\` 反代至 \`http://127.0.0.1:3200\`。
   - \`location /upstream-docs/\` 反代至 \`http://127.0.0.1:3200\`（用于原版文档 iframe）。
   - 保留 \`proxy_set_header Host $http_host;\` 与 \`proxy_set_header X-Forwarded-Proto $scheme;\`。
   - 注意不要代理 \`/api-docs\`（该路径为 \`web-admin\` 前端路由，内部请求 \`/api/v1/admin/api-docs\`）。
3. 重载宿主机 Nginx：\`nginx -t && systemctl reload nginx\`。

## 5. 验收

\`\`\`sh
# Docker 后端直连验收
curl -fsS http://127.0.0.1:3200/api/v1/health
curl -fsS http://127.0.0.1:3200/api/v1/lib/platform/list
curl -fsS http://127.0.0.1:3200/qq/openapi.json

# 宿主机反代验收（将 80 替换为实际站点地址与端口）
curl -fsS http://127.0.0.1/api/v1/health
curl -fsS -o /dev/null -w 'Admin HTTP %{http_code}\\n' http://127.0.0.1/
curl -fsS -o /dev/null -w 'WY docs HTTP %{http_code}\\n' http://127.0.0.1/upstream-docs/wy/docs/
\`\`\`

更多备份、升级与故障排查见 [完整部署指南](DEPLOYMENT.md)。
`;
}

function buildAdmin({ skipBuild, forceInstall }) {
  if (skipBuild) {
    if (!fs.existsSync(path.join(ADMIN_DIST_DIR, 'index.html'))) {
      throw new Error('指定了 --skip-build，但未找到 admin/dist/index.html');
    }
    console.log('跳过构建，复用现有 admin/dist');
    return;
  }
  const hasNodeModules = fs.existsSync(path.join(ADMIN_DIR, 'node_modules'));
  if (forceInstall || !hasNodeModules) {
    console.log('安装 admin 依赖...');
    runNpm(['ci', '--prefix', 'admin'], ROOT_DIR);
  }
  console.log('构建 admin -> web-admin 静态产物...');
  runNpm(['run', 'build', '--prefix', 'admin'], ROOT_DIR);
  if (!fs.existsSync(path.join(ADMIN_DIST_DIR, 'index.html'))) {
    throw new Error('admin 构建完成但未找到 admin/dist/index.html');
  }
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  ensureSafeOutputDir(OUT_DIR);
  buildAdmin(options);

  console.log(`清理输出目录：${OUT_DIR}`);
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const existingNacosConfig = path.join(OUT_DIR, NACOS_CONFIG);
  const legacyNacosConfig = path.join(OUT_DIR, 'server', NACOS_CONFIG);
  if (!fs.existsSync(existingNacosConfig) && fs.existsSync(legacyNacosConfig)) {
    const legacy = fs.readFileSync(legacyNacosConfig, 'utf8').replace(/\r\n/g, '\n');
    const example = fs.readFileSync(path.join(ROOT_DIR, NACOS_EXAMPLE), 'utf8').replace(/\r\n/g, '\n');
    if (legacy !== example) {
      fs.copyFileSync(legacyNacosConfig, existingNacosConfig, fs.constants.COPYFILE_EXCL);
    }
  }
  for (const entry of fs.readdirSync(OUT_DIR)) {
    if (entry === 'proxy-config.json' || entry === NACOS_CONFIG) continue;
    fs.rmSync(path.join(OUT_DIR, entry), { recursive: true, force: true });
  }

  const rootFiles = ['.dockerignore', '.env.example', 'compose.yaml', 'compose.acr.yaml', 'DEPLOYMENT.md', 'Dockerfile', 'README.md', NACOS_EXAMPLE];
  for (const fileName of rootFiles) {
    copyFileNormalized(path.join(ROOT_DIR, fileName), path.join(OUT_DIR, fileName));
  }
  copyFileNormalized(
    path.join(ROOT_DIR, 'deploy', 'nginx-admin.conf.example'),
    path.join(OUT_DIR, 'nginx.conf.example'),
  );

  for (const name of ['dockerStart.sh', 'PROXY-DEPLOY.md', 'ACR-DEPLOY.md', 'proxy-config.example.json']) {
    copyFileNormalized(path.join(ROOT_DIR, 'deploy', name), path.join(OUT_DIR, name));
  }

  copyDirectory(
    path.join(ROOT_DIR, 'server'),
    path.join(OUT_DIR, 'server'),
    (entry) => {
      if (entry.isDirectory() && ['node_modules', 'dist', 'data'].includes(entry.name)) return true;
      if (entry.isFile() && (/^\.env(\..+)?$/.test(entry.name) && entry.name !== '.env.example')) return true;
      if (entry.isFile() && entry.name === NACOS_CONFIG) return true;
      if (entry.isFile() && /\.db(-wal|-shm)?$/.test(entry.name)) return true;
      return false;
    },
  );

  copyDirectory(
    path.join(ROOT_DIR, 'music-engine'),
    path.join(OUT_DIR, 'music-engine'),
    (entry) => (entry.isDirectory() && ['vendor', 'dist'].includes(entry.name)) || (entry.isFile() && entry.name.endsWith('.exe')),
  );

  copyDirectory(
    path.join(ROOT_DIR, 'music-kg'),
    path.join(OUT_DIR, 'music-kg'),
    (entry) => entry.isDirectory() && ['upstream', 'node_modules'].includes(entry.name),
  );

  copyDirectory(
    path.join(ROOT_DIR, 'music-wy'),
    path.join(OUT_DIR, 'music-wy'),
    (entry) => entry.isDirectory() && entry.name === 'node_modules',
  );

  copyDirectory(path.join(ROOT_DIR, 'music-qq'), path.join(OUT_DIR, 'music-qq'));
  copyDirectory(path.join(ROOT_DIR, 'upstream-sources'), path.join(OUT_DIR, 'upstream-sources'));
  copyDirectory(ADMIN_DIST_DIR, path.join(OUT_DIR, 'web-admin'));

  const revision = getGitRevision();
  fs.writeFileSync(path.join(OUT_DIR, '部署说明.md'), buildDeployReadme(revision).replace(/\r\n/g, '\n'), 'utf8');

  const verifiedCount = verifyUpstreamSha256(path.join(OUT_DIR, 'upstream-sources'));
  console.log(`打包完成：${OUT_DIR}`);
  console.log(`版本：${revision} | 上游校验：${verifiedCount} 项通过 | 前端产物：web-admin/`);
}

main();
