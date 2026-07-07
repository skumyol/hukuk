#!/usr/bin/env bash
set -euo pipefail

# SPEC-007 §5 (D22) — Postgres backup script
# Creates a compressed pg_dump and uploads to off-VPS object storage (optional).
# Run via cron: 0 2 * * * /path/to/hukukai/scripts/backup.sh
#
# Required env:
#   POSTGRES_USER, POSTGRES_PASSWORD, POSTGRES_DB (or read from .env)
# Optional env:
#   BACKUP_DIR (default: ./backups)
#   BACKUP_RETENTION_DAYS (default: 7)
#   S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY (for off-VPS upload)

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# Load .env if present
if [[ -f "$ROOT_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT_DIR/.env"
  set +a
fi

POSTGRES_USER="${POSTGRES_USER:-hukukai}"
POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-hukukai_dev_pw}"
POSTGRES_DB="${POSTGRES_DB:-hukukai}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/hukukai_${TIMESTAMP}.sql.gz"

mkdir -p "$BACKUP_DIR"

echo "[backup] Starting pg_dump of database '$POSTGRES_DB'…"

PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
  -U "$POSTGRES_USER" \
  -h localhost \
  -p 5432 \
  -d "$POSTGRES_DB" \
  --format=custom \
  --compress=9 \
  --no-owner \
  --no-privileges \
  -f "$BACKUP_FILE"

FILE_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
echo "[backup] Created: $BACKUP_FILE ($FILE_SIZE)"

# Upload to S3-compatible object storage if configured
if [[ -n "${S3_ENDPOINT:-}" && -n "${S3_BUCKET:-}" ]]; then
  if command -v aws &>/dev/null; then
    echo "[backup] Uploading to S3: $S3_ENDPOINT/$S3_BUCKET/"
    AWS_ACCESS_KEY_ID="${S3_ACCESS_KEY_ID:-}" \
    AWS_SECRET_ACCESS_KEY="${S3_SECRET_ACCESS_KEY:-}" \
    aws s3 cp "$BACKUP_FILE" "s3://$S3_BUCKET/$(basename "$BACKUP_FILE")" \
      --endpoint-url "$S3_ENDPOINT" \
      --region "${S3_REGION:-us-east-1}" \
      --quiet
    echo "[backup] Uploaded to S3."
  else
    echo "[backup] WARNING: aws CLI not found, skipping S3 upload" >&2
  fi
else
  echo "[backup] No S3 configured, backup is local only."
fi

# Prune old local backups
echo "[backup] Pruning backups older than $BACKUP_RETENTION_DAYS days…"
find "$BACKUP_DIR" -name "hukukai_*.sql.gz" -mtime +"$BACKUP_RETENTION_DAYS" -delete
PRUNED_COUNT=$(find "$BACKUP_DIR" -name "hukukai_*.sql.gz" | wc -l | tr -d ' ')
echo "[backup] Done. $PRUNED_COUNT backup(s) retained locally."

# Also dump Kratos database if it exists
KRATOS_DB="kratos"
KRATOS_BACKUP_FILE="$BACKUP_DIR/kratos_${TIMESTAMP}.sql.gz"
if PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -lqt | cut -d'|' -f1 | grep -qw "$KRATOS_DB"; then
  echo "[backup] Backing up Kratos database…"
  PGPASSWORD="$POSTGRES_PASSWORD" pg_dump \
    -U "$POSTGRES_USER" \
    -h localhost \
    -p 5432 \
    -d "$KRATOS_DB" \
    --format=custom \
    --compress=9 \
    --no-owner \
    --no-privileges \
    -f "$KRATOS_BACKUP_FILE"
  echo "[backup] Kratos backup: $KRATOS_BACKUP_FILE"
fi

echo "[backup] All backups complete."
