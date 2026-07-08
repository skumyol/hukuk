#!/usr/bin/env bash
set -euo pipefail

# Prod script — starts full stack for production
cd "$(dirname "$0")/hukukai"

# SPEC-007 §3 (D10) — Auto-decrypt SOPS secrets before starting services.
# If secrets.enc.yaml exists and SOPS_AGE_KEY_FILE is set, decrypt to .env.
decrypt_secrets_if_needed() {
  local ENCRYPTED_FILE="secrets.enc.yaml"
  local ENV_FILE=".env"

  if [[ ! -f "$ENCRYPTED_FILE" ]]; then
    return 0
  fi

  if [[ -z "${SOPS_AGE_KEY_FILE:-}" && -z "${SOPS_AGE_KEY:-}" ]]; then
    if [[ ! -f "$ENV_FILE" ]]; then
      echo "[prod] WARNING: secrets.enc.yaml exists but SOPS_AGE_KEY_FILE not set and no .env found." >&2
      echo "[prod] Set SOPS_AGE_KEY_FILE or create .env manually." >&2
      return 1
    fi
    return 0
  fi

  if ! command -v sops &>/dev/null; then
    echo "[prod] ERROR: sops not installed but secrets.enc.yaml exists." >&2
    return 1
  fi

  echo "[prod] Decrypting SOPS secrets → .env"
  SOPS_AGE_KEY_FILE="${SOPS_AGE_KEY_FILE:-}" sops --decrypt "$ENCRYPTED_FILE" > "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo "[prod] Secrets decrypted."
}

case "${1:-start}" in
  --check)
    # Check if services are running
    docker compose -f docker-compose.prod.yml ps
    exit 0
    ;;
  start)
    decrypt_secrets_if_needed
    echo "[prod] starting production stack…"
    docker compose -f docker-compose.prod.yml up -d
    echo "[prod] stack started. Use '$0 --check' to verify."
    ;;
  stop)
    echo "[prod] stopping production stack…"
    docker compose -f docker-compose.prod.yml down
    ;;
  restart)
    decrypt_secrets_if_needed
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
  secrets-check)
    bash scripts/verify-secrets.sh
    ;;
  secrets-init)
    bash scripts/setup-secrets.sh "${2:-}"
    ;;
  secrets-rotate)
    SOPS_AGE_KEY_FILE="${SOPS_AGE_KEY_FILE:-}" bash scripts/secrets-rotate.sh "${2:-}"
    ;;
  *)
    echo "Usage: $0 {start|stop|restart|logs [service]|migrate|backup|restore-drill|secrets-check|secrets-init|secrets-rotate|--check}"
    exit 1
    ;;
esac
