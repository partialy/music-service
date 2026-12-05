#!/bin/sh
# Linux Docker Engine (systemd), Docker Compose V2, Python 3 and curl.
set -eu
umask 077

cd "$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
PROXY_CONFIG=proxy-config.json
PROJECT=music-service
PASSWORD=
PASSWORD_OVERRIDE=0
CHECK_CONFIG=0
ASSUME_YES=0
BUILD_ONLY=0
QQ_ONLY=0
usage() {
    cat <<'HELP'
Music Service Docker deploy (temporary authenticated HTTPS proxy)
  sh dockerStart.sh
  sh dockerStart.sh -pass='your password'
  sh dockerStart.sh --qq
  sh dockerStart.sh --qq --build-only
  sh dockerStart.sh -pass='your password' --yes --build-only
Options:
  -pass=VALUE       override configured password; empty config prompts without echo
  --check-config    validate proxy-config.json only, without touching Docker
  -project=NAME     existing Compose project name (default music-service)
  --yes             allow temporary Docker daemon restarts without prompt
  --qq              update only music-qq and music-service (no dependency recreation)
  --build-only      build selected images, do not start/recreate services
  -h, --help        show help
Warning: temporary daemon proxy setup and rollback restart Docker;
         other containers may be interrupted. Preserve .env and volumes.
HELP
}
die() { printf '%s\n' "$*" >&2; exit 1; }
for arg in "$@"; do
    case "$arg" in
        -pass=*) PASSWORD=${arg#-pass=}; PASSWORD_OVERRIDE=1 ;;
        -project=*) PROJECT=${arg#-project=} ;;
        --yes|-yes) ASSUME_YES=1 ;;
        --build-only) BUILD_ONLY=1 ;;
        --qq) QQ_ONLY=1 ;;
        --check-config) CHECK_CONFIG=1 ;;
        -h|--help) usage; exit 0 ;;
        *) die "Unknown option: $arg" ;;
    esac
done
# Read configuration before any Docker changes. No shell evaluation of JSON.
unset arg
command -v python3 >/dev/null 2>&1 || die 'Missing dependency: python3'
if [ ! -e "$PROXY_CONFIG" ]; then
    [ ! -L "$PROXY_CONFIG" ] || die 'Proxy config must not be a symlink.'
    [ -f proxy-config.example.json ] || die 'Missing proxy-config.json and example.'
    # Never overwrite an existing config (including another invocation's).
    (set -C; cat proxy-config.example.json > "$PROXY_CONFIG") || die 'Cannot create proxy-config.json'
    chmod 600 "$PROXY_CONFIG"
    printf '%s\n' 'Created proxy-config.json from example.'
fi
[ -f "$PROXY_CONFIG" ] && [ ! -L "$PROXY_CONFIG" ] || die 'Proxy config must be a regular file.'
PROXY_FIELDS=$(python3 - "$PROXY_CONFIG" <<'PY'
import json, os, re, stat, sys
from urllib.parse import urlsplit
try:
    with open(sys.argv[1], encoding="utf-8-sig") as f:
        cfg = json.load(f)
    if not isinstance(cfg, dict) or set(cfg) - {"url", "username", "password"}:
        raise ValueError()
    url, user, password = cfg["url"], cfg["username"], cfg.get("password", "")
    if not all(isinstance(v, str) and not any(ord(c) < 32 or ord(c) == 127 for c in v) for v in (url, user, password)):
        raise ValueError()
    u = urlsplit(url)
    if (u.scheme != "https" or not u.hostname or not u.port
            or u.username is not None or u.password is not None
            or u.path not in ("", "/") or u.query or u.fragment
            or not re.fullmatch(r"[a-zA-Z0-9.:-]+", u.hostname)
            or not user.strip() or any(c.isspace() for c in url)):
        raise ValueError()
    if password and os.name == "posix" and stat.S_IMODE(os.stat(sys.argv[1]).st_mode) & 0o077:
        raise PermissionError()
    print(u.scheme, u.hostname, u.port, user, password, "END", sep="\n")
except PermissionError:
    sys.exit("Proxy config permissions unsafe; run chmod 600 proxy-config.json")
except (OSError, ValueError, TypeError, KeyError):
    sys.exit("Invalid proxy-config.json: expected HTTPS url with explicit port, username, optional password")
PY
) || die 'Proxy configuration validation failed.'
{
    IFS= read -r PROXY_SCHEME
    IFS= read -r PROXY_HOST
    IFS= read -r PROXY_PORT
    IFS= read -r PROXY_USER
    IFS= read -r CONFIG_PASSWORD
    IFS= read -r CONFIG_END
} <<EOF
$PROXY_FIELDS
EOF
unset PROXY_FIELDS
[ "$CONFIG_END" = END ] || die 'Invalid proxy configuration fields.'
unset CONFIG_END
if [ "$PASSWORD_OVERRIDE" = 0 ]; then PASSWORD=$CONFIG_PASSWORD; fi
unset CONFIG_PASSWORD
if [ "$CHECK_CONFIG" = 1 ]; then
    unset PASSWORD
    printf '%s\n' 'Proxy config valid (credentials not displayed).'
    exit 0
fi
case "$PROJECT" in ''|*[!a-z0-9_-]*|[-_]*) die 'Invalid Compose project name.' ;; esac
[ "$(id -u)" = 0 ] || die 'Run as root (Linux Docker Engine, systemd).'
for bin in docker dockerd systemctl python3 curl sha256sum flock mktemp stat cmp; do
    command -v "$bin" >/dev/null 2>&1 || die "Missing dependency: $bin"
done
[ -f compose.yaml ] && [ -f Dockerfile ] || die 'Run from the complete release/docker directory.'
[ -f .env ] || die 'Missing .env. Copy .env.example and configure credentials first; existing .env is never overwritten.'
if [ ! -e nacos-config.json ]; then
    nacos_source=server/nacos-config.json
    [ -f "$nacos_source" ] || nacos_source=nacos-config.example.json
    [ -r "$nacos_source" ] || die 'Missing Nacos configuration and template.'
    # The container runs as node and needs read access to the bind-mounted file.
    (umask 022; set -C; cat "$nacos_source" > nacos-config.json) || die 'Cannot create nacos-config.json.'
    printf 'Created nacos-config.json from %s.\n' "$nacos_source"
fi
[ -f nacos-config.json ] || die 'nacos-config.json must be a file.'
[ "$(docker context show)" = default ] || die 'Use the local default Docker context.'
case "${DOCKER_HOST:-unix:///var/run/docker.sock}" in unix:///var/run/docker.sock|unix:///run/docker.sock) ;; *) die 'Only local Docker socket is supported.' ;; esac
[ -z "${DOCKER_CONTEXT:-}" ] || [ "$DOCKER_CONTEXT" = default ] || die 'Remote Docker context is not supported.'
systemctl is-active --quiet docker || die 'Docker service is not active.'
docker compose version
docker compose -p "$PROJECT" -f compose.yaml config --quiet
(cd upstream-sources && sha256sum -c SHA256SUMS)
# Require the standard daemon configuration location; do not edit custom daemon files.
case "$(systemctl show docker --property=ExecStart --value)" in
    *--config-file*) die 'Custom dockerd --config-file detected. Configure its proxy manually.' ;;
esac
CONFIG=/etc/docker/daemon.json
[ ! -L "$CONFIG" ] || die 'daemon.json is a symlink; refusing to replace it.'
[ ! -e "$CONFIG" ] || [ -f "$CONFIG" ] || die 'daemon.json is not a regular file.'
if [ "$ASSUME_YES" = 0 ]; then
    printf 'Docker will restart twice (enable proxy, restore original configuration). Other services may be interrupted. Continue? [y/N] ' >&2
    IFS= read -r confirm </dev/tty || die 'No interactive terminal. Use --yes only if restart is acceptable.'
    case "$confirm" in y|Y|yes|YES) ;; *) die 'Cancelled without changing Docker.' ;; esac
fi
if [ -z "$PASSWORD" ]; then
    [ -c /dev/tty ] || die 'A terminal or -pass=VALUE is required.'
    printf 'HTTP proxy password: ' >&2
    tty_state=$(stty -g </dev/tty) || die 'Cannot read terminal settings.'
    trap 'stty "$tty_state" </dev/tty 2>/dev/null || true; exit 130' INT HUP TERM
    stty -echo </dev/tty
    read_ok=0
    IFS= read -r PASSWORD </dev/tty && read_ok=1
    stty "$tty_state" </dev/tty
    trap - INT HUP TERM
    printf '\n' >&2
    [ "$read_ok" = 1 ] || die 'Password input failed.'
fi
[ -n "$PASSWORD" ] || die 'Proxy password must not be empty.'
mkdir -p /run/lock /etc/docker
exec 9>/run/lock/music-service-docker-proxy.lock
flock -n 9 || die 'Another Music Service proxy deployment is in progress.'
TMP=$(mktemp -d /run/music-service-build.XXXXXX)
CONFIG_CHANGED=0
ORIGINAL_EXISTS=0
BACKUP=
ORIGINAL_MODE=
STAGED=
restore_docker() {
    [ "$CONFIG_CHANGED" = 1 ] || return 0
    # Detect concurrent changes rather than overwriting another administrator's config.
    if ! cmp -s "$CONFIG" "$TMP/daemon.generated.json"; then
        printf 'Docker config changed externally. Restore the original backup manually: %s\n' "${BACKUP:-originally absent}" >&2
        return 1
    fi
    if [ "$ORIGINAL_EXISTS" = 1 ]; then
        STAGED=$(mktemp /etc/docker/.music-service-restore.XXXXXX) || return 1
        cp -p "$BACKUP" "$STAGED" || return 1
        chmod "$ORIGINAL_MODE" "$STAGED" || return 1
        mv -f "$STAGED" "$CONFIG" || return 1
        STAGED=
    else
        rm -f "$CONFIG" || return 1
    fi
    CONFIG_CHANGED=0
    printf '%s\n' 'Restoring original Docker daemon settings...'
    if ! systemctl restart docker || ! docker info >/dev/null 2>&1; then
        printf '%s\n' 'Original settings restored on disk, but Docker did not restart successfully. Check systemctl status docker.' >&2
        return 1
    fi
}
cleanup() {
    rc=$?
    trap - EXIT INT HUP TERM
    if ! restore_docker; then rc=1; fi
    unset PROXY PASSWORD
    if [ -n "$STAGED" ]; then rm -f "$STAGED"; fi
    # Only remove files created by this invocation, not the project or other temp directories.
    rm -f "$TMP/daemon.generated.json"
    rmdir "$TMP" 2>/dev/null || true
    exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
trap 'exit 129' HUP
# Encode userinfo, including special characters in the password.
PROXY=$(printf '%s' "$PASSWORD" | python3 -c 'import sys,urllib.parse; print(sys.argv[4]+"://"+urllib.parse.quote(sys.argv[1],safe="")+":"+urllib.parse.quote(sys.stdin.read(),safe="")+"@"+("["+sys.argv[2]+"]" if ":" in sys.argv[2] else sys.argv[2])+":"+sys.argv[3])' "$PROXY_USER" "$PROXY_HOST" "$PROXY_PORT" "$PROXY_SCHEME")
unset PASSWORD
printf '%s\n' 'Testing authenticated HTTPS proxy and HTTPS access...'
proxy_curl() {
    HTTP_PROXY="$PROXY" HTTPS_PROXY="$PROXY" http_proxy="$PROXY" https_proxy="$PROXY"     NO_PROXY= no_proxy= ALL_PROXY= all_proxy= curl "$@"
}
# Registry /v2/ legitimately returns 401 before authentication.
status=$(proxy_curl --silent --show-error --connect-timeout 10 --max-time 30 -o /dev/null -w '%{http_code}' https://registry-1.docker.io/v2/)
[ "$status" = 401 ] || [ "$status" = 200 ] || die "Docker Registry probe returned HTTP $status."
proxy_curl --fail --silent --show-error --connect-timeout 10 --max-time 30 -o /dev/null https://auth.docker.io/token?service=registry.docker.io\&scope=repository:library/node:pull
proxy_curl --fail --silent --show-error --connect-timeout 10 --max-time 30 -o /dev/null https://registry.npmjs.org/
# QQ adds a GHCR uv image and locked Python dependencies.
status=$(proxy_curl --silent --show-error --connect-timeout 10 --max-time 30 -o /dev/null -w '%{http_code}' https://ghcr.io/v2/)
[ "$status" = 401 ] || [ "$status" = 200 ] || die "GHCR probe returned HTTP $status."
# Probe a locked dependency without downloading the full PyPI index.
proxy_curl --fail --silent --show-error --connect-timeout 10 --max-time 30 -o /dev/null https://pypi.org/simple/idna/
printf '%s\n' 'Proxy probes passed: Docker Hub, npm, GHCR, PyPI.'
# Temporary daemon config contains proxy credentials; protect and restore it.
if [ -f "$CONFIG" ]; then
    ORIGINAL_EXISTS=1
    ORIGINAL_MODE=$(stat -c %a "$CONFIG")
    BACKUP=$(mktemp /etc/docker/daemon.json.music-service-backup.XXXXXX)
    cp -p "$CONFIG" "$BACKUP"
    chmod 600 "$BACKUP"
    printf 'Original Docker config backup: %s\n' "$BACKUP"
fi
MUSIC_BUILD_PROXY="$PROXY" python3 - "$CONFIG" "$TMP/daemon.generated.json" <<'PY'
import json, os, sys
source, target = sys.argv[1:]
proxy = os.environ["MUSIC_BUILD_PROXY"]
if os.path.exists(source):
    with open(source, encoding="utf-8") as file:
        config = json.load(file)
else:
    config = {}
if not isinstance(config, dict):
    raise SystemExit("Invalid Docker daemon JSON object")
settings = config.get("proxies", {})
if not isinstance(settings, dict):
    raise SystemExit("Invalid Docker daemon proxies configuration")
config["proxies"] = dict(settings, **{
    "http-proxy": proxy, "https-proxy": proxy,
    "no-proxy": "localhost,127.0.0.1,::1",
})
# Use Docker Hub through the HTTPS proxy instead of an unreliable mirror.
config["registry-mirrors"] = []
with open(target, "w", encoding="utf-8") as file:
    json.dump(config, file, indent=2)
    file.write("\n")
PY
dockerd --validate --config-file "$TMP/daemon.generated.json"
STAGED=$(mktemp /etc/docker/.music-service-daemon.XXXXXX)
cp "$TMP/daemon.generated.json" "$STAGED"
chmod 600 "$STAGED"
mv -f "$STAGED" "$CONFIG"
STAGED=
CONFIG_CHANGED=1
printf '%s\n' 'Restarting Docker with temporary proxy...'
systemctl restart docker
# Docker may redact proxy authentication in docker info.
for field in HTTPProxy HTTPSProxy; do
    docker info --format "{{.$field}}" | python3 -c 'import sys,urllib.parse; u=urllib.parse.urlsplit(sys.stdin.read().strip()); sys.exit(0 if u.scheme==sys.argv[3] and u.hostname==sys.argv[1] and u.port==int(sys.argv[2]) else 1)' "$PROXY_HOST" "$PROXY_PORT" "$PROXY_SCHEME" || die "Docker daemon $field was not activated."
done
# External HTTPS proxy works over normal build networking.
if [ "$QQ_ONLY" = 1 ]; then
    set -- music-qq music-service
    printf '%s\n' 'Building QQ and gateway images through authenticated HTTPS proxy...'
else
    set --
    printf '%s\n' 'Building all Compose images through authenticated HTTPS proxy...'
fi
(
    export HTTP_PROXY="$PROXY" HTTPS_PROXY="$PROXY" http_proxy="$PROXY" https_proxy="$PROXY"
    export NO_PROXY=localhost,127.0.0.1,::1 no_proxy=localhost,127.0.0.1,::1
    unset ALL_PROXY all_proxy
    docker compose -p "$PROJECT" -f compose.yaml --progress plain build --builder default         --build-arg HTTP_PROXY --build-arg HTTPS_PROXY         --build-arg http_proxy --build-arg https_proxy         --build-arg NO_PROXY --build-arg no_proxy "$@"
)
printf '%s\n' 'Selected images built successfully.'
# Restore before starting/updating project containers, so no build proxy persists.
restore_docker || die 'Failed to restore original Docker configuration; refusing to start services.'
if [ "$BUILD_ONLY" = 1 ]; then
    printf '%s\n' 'Build only: no Compose containers were started or recreated.'
    exit 0
fi
if [ "$QQ_ONLY" = 1 ]; then
    docker compose -p "$PROJECT" -f compose.yaml up -d --no-build --pull never --no-deps music-qq music-service
else
    docker compose -p "$PROJECT" -f compose.yaml up -d --no-build --pull never
fi
docker compose -p "$PROJECT" -f compose.yaml ps
printf '%s\n' 'Deployment completed. The web-admin directory remains hosted by Nginx/Caddy.'
