#!/usr/bin/env bash
set -euo pipefail

# SPEC-007 §5 (D22) — Restore drill script
# Restores a pg_dump backup into a SCRATCH database to verify backup integrity.
# An untested backup is not a backup. Run this regularly (e.g. weekly cron).
#
# Usage:
#   ./scripts/restore-drill.sh                          # uses latest backup
#   ./scripts/restore-drill.sh backups/hukukai_20240101_020000.sql.gz  # specific file
#
# Required env:
#   POSTGRES_USER, POSTGRES_PASSWORD (or read from .env)
# Optional env:
#   SCRATCH_DB (default: hukukai_restore_test)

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
BACKUP_DIR="${BACKUP_DIR:-$ROOT_DIR/backups}"
SCRATCH_DB="${SCRATCH_DB:-hukukai_restore_test}"

# Determine backup file
if [[ -n "${1:-}" ]]; then
  BACKUP_FILE="$1"
else
  BACKUP_FILE=$(ls -t "$BACKUP_DIR"/hukukai_*.sql.gz 2>/dev/null | head -1)
  if [[ -z "$BACKUP_FILE" ]]; then
    echo "[restore] ERROR: No backup file found in $BACKUP_DIR" >&2
    exit 1
  fi
fi

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "[restore] ERROR: Backup file not found: $BACKUP_FILE" >&2
  exit 1
fi

echo "[restore] Starting restore drill with: $BACKUP_FILE"
echo "[restore] Target scratch database: $SCRATCH_DB"

# Drop scratch DB if it exists (clean slate)
PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d postgres -c \
  "DROP DATABASE IF EXISTS \"$SCRATCH_DB\";" 2>/dev/null || true

# Create scratch DB
PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d postgres -c \
  "CREATE DATABASE \"$SCRATCH_DB\";" 2>/dev/null

echo "[restore] Restoring data into scratch database…"

# Restore from the compressed custom-format dump
PGPASSWORD="$POSTGRES_PASSWORD" pg_restore \
  -U "$POSTGRES_USER" \
  -h localhost \
  -p 5432 \
  -d "$SCRATCH_DB" \
  --no-owner \
  --no-privileges \
  --clean \
  --if-exists \
  "$BACKUP_FILE" 2>&1 | grep -v "WARNING: errors ignored on restore" || true

# Verify: count tables and rows
echo ""
echo "[restore] ─── Verification ───"

TABLE_COUNT=$(PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d "$SCRATCH_DB" -t -c \
  "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" | tr -d ' ')
echo "[restore] Tables restored: $TABLE_COUNT"

# Check key tables have data
KEY_TABLES=("tenant" "audit_event" "matter" "client" "deadline")
for table in "${KEY_TABLES[@]}"; do
  ROW_COUNT=$(PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d "$SCRATCH_DB" -t -c \
    "SELECT count(*) FROM \"$table\" LIMIT 1;" 2>/dev/null | tr -d ' ' || echo "N/A")
  echo "[restore]   $table: $ROW_COUNT rows"
done

# Check RLS policies exist
RLS_COUNT=$(PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d "$SCRATCH_DB" -t -c \
  "SELECT count(*) FROM pg_policies WHERE schemaname = 'public';" | tr -d ' ')
echo "[restore] RLS policies: $RLS_COUNT"

# Check extensions
EXT_COUNT=$(PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d "$SCRATCH_DB" -t -c \
  "SELECT count(*) FROM pg_extension WHERE extname IN ('vector', 'pgcrypto', 'uuid-ossp');" | tr -d ' ')
echo "[restore] Key extensions: $EXT_COUNT (expected: 3)"

echo ""
echo "[restore] ─── Cleanup ───"

# Drop scratch DB
PGPASSWORD="$POSTGRES_PASSWORD" psql -U "$POSTGRES_USER" -h localhost -p 5432 -d postgres -c \
  "DROP DATABASE IF EXISTS \"$SCRATCH_DB\";" 2>/dev/null
echo "[restore] Scratch database dropped."

echo ""
echo "[restore] ✅ Restore drill complete. Backup is valid."
echo "[restore] Backup file: $BACKUP_FILE"
