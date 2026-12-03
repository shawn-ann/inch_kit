#!/usr/bin/env bash
# 兼容旧命令：deploy.sh 现在等同于 update.sh。
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec "$ROOT_DIR/deploy/update.sh" "$@"
