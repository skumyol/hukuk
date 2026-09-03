#!/usr/bin/env bash
set -euo pipefail

# HukukAI — Manual deploy to 147.93.110.53 (hukukai.skumyol.com)
# Usage: ./scripts/deploy-server.sh
#
# Prerequisites:
#   - SSH key access to skumyol@147.93.110.53
#   - .env.prod on the server at ~/hukukai/.env
#   - certbot + nginx on the server

SERVER="skumyol@147.93.110.53"
REMOTE_DIR="${REMOTE_DIR:-~/hukukai}"
COMPOSE_FILE="docker-compose.server.yml"

echo "=== HukukAI deploy to hukukai.skumyol.com ==="

# 1. Sync code to server
echo "[1/6] Syncing code to server..."
ssh "$SERVER" "mkdir -p $REMOTE_DIR"
rsync -avz --delete \
  --exclude '.git' \
  --exclude 'node_modules' \
  --exclude '.next' \
  --exclude '.env' \
  --exclude '.env.prod' \
  --exclude '__pycache__' \
  --exclude '*.pyc' \
  --exclude 'backend' \
  ./ "$SERVER:$REMOTE_DIR/"

# 2. Copy .env.prod if it exists locally (first deploy)
if [ -f ".env.prod" ]; then
  echo "[2/6] Copying .env.prod to server..."
  scp .env.prod "$SERVER:$REMOTE_DIR/.env"
fi

# 3. Build and start containers
echo "[3/6] Building and starting containers..."
ssh "$SERVER" "cd $REMOTE_DIR && docker compose -f $COMPOSE_FILE up -d --build"

# 4. Wait for services
echo "[4/6] Waiting for services to start..."
sleep 15

# 5. Run migrations
echo "[5/6] Running database migrations..."
ssh "$SERVER" "cd $REMOTE_DIR && docker compose -f $COMPOSE_FILE exec -T api bun run db:generate"
ssh "$SERVER" "cd $REMOTE_DIR && docker compose -f $COMPOSE_FILE exec -T api bun run db:migrate"

# 6. Health check
echo "[6/6] Health check..."
HEALTH_URL="https://hukukai.skumyol.com/api/health.ping"
for i in $(seq 1 10); do
  if curl -sf "$HEALTH_URL" > /dev/null 2>&1; then
    echo "✓ API health check passed"
    echo ""
    echo "Deploy complete: https://hukukai.skumyol.com"
    exit 0
  fi
  if [[ $i -eq 10 ]]; then
    echo "✗ Health check failed after 10 attempts"
    echo "  Check: ssh $SERVER 'cd $REMOTE_DIR && docker compose -f $COMPOSE_FILE logs --tail=50'"
    exit 1
  fi
  echo "  Attempt $i failed, retrying in 5s..."
  sleep 5
done
