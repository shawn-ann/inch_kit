#!/usr/bin/env bash
# 服务器本地构建并重启 InchKit。
# 用法：在服务器上执行
#   /root/inch-kit/deploy/update.sh
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [ ! -f .env ]; then
  echo "缺少 $ROOT_DIR/.env，请先按 deploy/.env.example 配置" >&2
  exit 1
fi

APP_PORT="${APP_PORT:-3010}"
RESUME_MARKER="--after-self-update"

echo "==> 拉取 origin/master"
git fetch origin master
git update-ref refs/remotes/origin/master FETCH_HEAD
git reset --hard FETCH_HEAD
echo "==> 当前提交: $(git log --oneline -1)"

# update.sh 自身可能在这个提交里更新了；重新执行新版本。
if [ "${1:-}" != "$RESUME_MARKER" ]; then
  exec "$ROOT_DIR/deploy/update.sh" "$RESUME_MARKER"
fi

COMPOSE=(
  docker compose
  --env-file "$ROOT_DIR/.env"
  -f "$ROOT_DIR/docker-compose.yml"
)

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  echo "==> 构建 inchkit 镜像"
  "${COMPOSE[@]}" build inchkit
fi

echo "==> 重启服务"
"${COMPOSE[@]}" up -d --remove-orphans
"${COMPOSE[@]}" ps

echo "==> 检查 InchKit 健康状态"
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${APP_PORT}/" >/dev/null 2>&1; then
    echo "==> InchKit 已就绪：http://127.0.0.1:${APP_PORT}"
    break
  fi
  sleep 2
done

if ! curl -fsS "http://127.0.0.1:${APP_PORT}/" >/dev/null 2>&1; then
  echo "健康检查失败，输出最近日志：" >&2
  "${COMPOSE[@]}" logs --tail 80 inchkit >&2
  exit 1
fi

echo "==> 首次部署如未配置域名，执行："
echo "    $ROOT_DIR/deploy/setup-nginx.sh inchkit.hootooa.com you@example.com"

echo "==> 清理悬空镜像"
docker image prune -f

echo "==> 更新完成"
