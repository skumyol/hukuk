#!/usr/bin/env bash
set -euo pipefail

# O2 — Staging deployment script
# SSH-based deploy to staging VPS, runs migrations, verifies health

STAGING_HOST="${STAGING_HOST:-staging.hukukai.local}"
STAGING_USER="${STAGING_USER:-deploy}"
STAGING_DIR="${STAGING_DIR:-/opt/hukukai}"
COMPOSE_FILE="docker-compose.staging.yml"

echo "Deploying to staging: $STAGING_HOST"

# Sync code to staging
echo "Pulling latest code on staging..."
ssh "${STAGING_USER}@${STAGING_HOST}" "cd $STAGING_DIR && git pull --ff-only"

# Run docker compose
echo "Starting containers..."
ssh "${STAGING_USER}@${STAGING_HOST}" "cd $STAGING_DIR && docker compose -f $COMPOSE_FILE up -d --build"

# Wait for services to be ready
echo "Waiting for services to start..."
sleep 10

# Run migrations
echo "Running database migrations..."
ssh "${STAGING_USER}@${STAGING_HOST}" "cd $STAGING_DIR && docker compose -f $COMPOSE_FILE exec -T api bun run db:migrate"

# Health check
echo "Performing health check..."
HEALTH_URL="https://${STAGING_HOST}/api/health"
for i in $(seq 1 5); do
  if curl -sf "$HEALTH_URL" > /dev/null 2>&1; then
    echo "✓ API health check passed"
    break
  fi
  if [[ $i -eq 5 ]]; then
    echo "✗ API health check failed after 5 attempts"
    exit 1
  fi
  echo "  Attempt $i failed, retrying in 5s..."
  sleep 5
done

echo ""
echo "Staging deployment complete: $STAGING_HOST"
