#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

check_running() {
  web_status="stopped"
  api_status="stopped"
  if lsof -nP -iTCP:3000 -sTCP:LISTEN >/dev/null 2>&1; then
    web_status="running"
  fi
  if lsof -nP -iTCP:4000 -sTCP:LISTEN >/dev/null 2>&1; then
    api_status="running"
  fi
  echo "web:${web_status}"
  echo "api:${api_status}"
}

if [[ "${1:-}" == "--check" ]]; then
  check_running
  exit 0
fi

if ! command -v bun >/dev/null 2>&1; then
  echo "bun is required" >&2
  exit 1
fi

check_running
bun install --cwd "$ROOT_DIR"
bun run --cwd "$ROOT_DIR" dev:web
