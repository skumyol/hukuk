#!/usr/bin/env bash
set -euo pipefail

# SPEC-007 §2 — Staging stack management
# Staging runs on a separate (cheaper) VPS with the same images/migrations.
# Usage: ./run_staging.sh {start|stop|restart|logs [service]|migrate|--check}

cd "$(dirname "$0")/hukukai"

case "${1:-start}" in
  --check)
    docker compose -f docker-compose.staging.yml ps
    exit 0
    ;;
  start)
    echo "[staging] starting staging stack…"
    docker compose -f docker-compose.staging.yml up -d
    echo "[staging] stack started. Use '$0 --check' to verify."
    ;;
  stop)
    echo "[staging] stopping staging stack…"
    docker compose -f docker-compose.staging.yml down
    ;;
  restart)
    echo "[staging] restarting staging stack…"
    docker compose -f docker-compose.staging.yml restart
    ;;
  logs)
    docker compose -f docker-compose.staging.yml logs -f "${2:-}"
    ;;
  migrate)
    echo "[staging] running migrations…"
    cd apps/api
    MIGRATION_DATABASE_URL="${MIGRATION_DATABASE_URL:?Set MIGRATION_DATABASE_URL}" bun run db:migrate
    DATABASE_URL="${DATABASE_URL:?Set DATABASE_URL}" bun run db:lint
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|logs [service]|migrate|--check}"
    exit 1
    ;;
esac
