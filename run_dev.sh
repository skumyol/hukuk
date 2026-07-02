#!/usr/bin/env bash
set -euo pipefail

# Dev script — starts Docker Compose stack, runs migrations, then starts Web + API + worker
cd "$(dirname "$0")/hukukai"

echo "[dev] starting Docker Compose stack…"
docker compose -f docker-compose.dev.yml up -d postgres pgbouncer kratos kratos-migrate mailpit

echo "[dev] waiting for Postgres…"
until docker compose -f docker-compose.dev.yml exec -T postgres pg_isready -U hukukai; do
  sleep 1
done

echo "[dev] running Drizzle migrations + RLS…"
cd apps/api
MIGRATION_DATABASE_URL="postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai" bun run db:generate
MIGRATION_DATABASE_URL="postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai" bun run db:migrate

echo "[dev] running RLS lint…"
DATABASE_URL="postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai" bun run db:lint

echo "[dev] starting Web on :3000, API on :4000, and worker…"
cd ../..
ENABLE_MOCK_DATA=true DATABASE_URL="postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai" bun run --filter '@hukukai/api' dev &
API_PID=$!
DATABASE_URL="postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai" bun run --filter '@hukukai/api' worker &
WORKER_PID=$!
ENABLE_MOCK_DATA=true bun run --filter '@hukukai/web' dev &
WEB_PID=$!

trap "kill $API_PID $WORKER_PID $WEB_PID; docker compose -f hukukai/docker-compose.dev.yml down" EXIT

wait
