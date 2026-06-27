#!/usr/bin/env bash
set -euo pipefail
ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

if [[ "${1:-}" == "--check" ]]; then
  if [[ -d "$ROOT_DIR/apps/web/.next" ]]; then
    echo "web_build:present"
  else
    echo "web_build:missing"
  fi
  exit 0
fi

if ! command -v bun >/dev/null 2>&1; then
  echo "bun is required" >&2
  exit 1
fi

bun install --cwd "$ROOT_DIR"
bun run --cwd "$ROOT_DIR" typecheck
bun run --cwd "$ROOT_DIR" build
