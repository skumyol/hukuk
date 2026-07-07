#!/usr/bin/env bash
set -euo pipefail

# Prod script — starts full stack for production
cd "$(dirname "$0")/hukukai"

case "${1:-start}" in
  --check)
    # Check if services are running
    docker compose -f docker-compose.prod.yml ps
    exit 0
    ;;
  start)
    echo "[prod] starting production stack…"
    docker compose -f docker-compose.prod.yml up -d
    echo "[prod] stack started. Use '$0 --check' to verify."
    ;;
  stop)
    echo "[prod] stopping production stack…"
    docker compose -f docker-compose.prod.yml down
    ;;
  restart)
    echo "[prod] restarting production stack…"
    docker compose -f docker-compose.prod.yml restart
    ;;
  logs)
    docker compose -f docker-compose.prod.yml logs -f "${2:-}"
    ;;
  migrate)
    echo "[prod] running migrations…"
    cd apps/api
    MIGRATION_DATABASE_URL="${MIGRATION_DATABASE_URL:-postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai}" bun run db:migrate
    DATABASE_URL="${DATABASE_URL:-postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai}" bun run db:lint
    ;;
  backup)
    echo "[prod] running manual backup…"
    bash scripts/backup.sh
    ;;
  restore-drill)
    echo "[prod] running restore drill…"
    bash scripts/restore-drill.sh
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|logs [service]|migrate|backup|restore-drill|--check}"
    exit 1
    ;;
esac
