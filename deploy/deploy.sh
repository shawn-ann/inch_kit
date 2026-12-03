#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

if [ -f .env ]; then
  # shellcheck disable=SC1091
  source .env
fi

git pull --ff-only origin master

if [ "${SKIP_BUILD:-0}" != "1" ]; then
  docker compose build
fi

docker compose up -d

for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:3010/ >/dev/null 2>&1; then
    echo "InchKit is up on http://127.0.0.1:3010"
    exit 0
  fi
  sleep 2
done

echo "InchKit health check failed"
docker compose logs --tail 80
exit 1
