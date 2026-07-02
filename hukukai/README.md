# HukukAI

Web-first Turkish legal practice ERP with verified AI workflows and a native helper for local/UYAP-adjacent operations.

## Repo Map

```text
apps/web            Primary Next.js web app
apps/api            API/service skeleton and future system of record
apps/native-helper  Electron/local companion for UYAP portal-assist and local tasks
packages/domain     Shared domain entity types
packages/contracts  Shared API/RPC contracts
packages/ui         Design tokens and UI primitives
packages/config     Shared TypeScript configuration
```

## Architecture & Decisions

The canonical technical architecture lives at the repo root, not in this scaffold:

- **Architecture baseline:** [`../docs/architecture/system-architecture.md`](../docs/architecture/system-architecture.md) — every layer decided (D1–D33).
- **ADRs:** [`../docs/decisions/`](../docs/decisions/) — ADR-001…007.
- **Doc index:** [`../docs/00-index.md`](../docs/00-index.md).

This scaffold implements those decisions; when in doubt, the architecture doc is the source of truth.

## Strategy

The product targets high-volume Turkish law offices. It must cover practice ERP basics and enforcement workflows while using AI as a workflow accelerator, not as a generic chatbot.

Native helper responsibilities are intentionally narrow: local files, e-signature handoff, UYAP portal-assist under the user's own session, OCR, and optional local model inference.

## Commands

```bash
bun install
bun run typecheck
bun run test
bun run dev:web
bun run dev:api
bun run dev:helper
```

### Database (Slice 0 — Foundation)

Until pilot/real tenant data exists, the dev database is disposable and migrations may be squashed. Prefer one clean baseline migration over preserving noisy early migration history. After any real tenant or shared staging data matters, switch to forward-only migrations.

```bash
# One-command dev: starts Docker infra (Postgres, PgBouncer, Kratos, Mailpit),
# runs migrations + RLS lint, then launches Web (:3000), API (:4000), and worker.
../run_dev.sh

# Or start infra manually:
docker compose -f docker-compose.dev.yml up -d  # Postgres, PgBouncer, Kratos, Mailpit

# Run Drizzle migrations + RLS policies (uses superuser role)
cd apps/api && MIGRATION_DATABASE_URL=postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai bun run db:migrate

# RLS coverage lint (uses app role — NOSUPERUSER, NOBYPASSRLS)
cd apps/api && DATABASE_URL=postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai bun run db:lint

# Tenant isolation + PgBouncer spike tests
DATABASE_URL=postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai \
MIGRATION_DATABASE_URL=postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai \
PGBOUNCER_URL=postgres://hukukai_app:hukukai_dev_pw@localhost:6432/hukukai_app \
bun test
```

Two Postgres roles: `hukukai` (superuser, migrations only) and `hukukai_app` (NOSUPERUSER, NOBYPASSRLS, app runtime). Auth bootstrap uses `SECURITY DEFINER` functions, not a superuser app connection. Slice 0 is still in progress: add secrets handling, prod deploy/ops, restore drill, and remove/dev-gate mock production paths before real tenant data is used.

### Production

```bash
# Start prod infra (Postgres, PgBouncer, Kratos — no Mailpit)
# Requires .env with POSTGRES_PASSWORD, KRATOS_DSN, SMTP_CONNECTION_URI, etc.
../run_prod.sh start

# Check status
../run_prod.sh --check

# Run migrations against prod DB
../run_prod.sh migrate

# Stop / restart / logs
../run_prod.sh stop
../run_prod.sh restart
../run_prod.sh logs [service]
```

Prod compose (`docker-compose.prod.yml`) binds all ports to `127.0.0.1`, uses env-based secrets with fail-fast guards, and runs Kratos without `--dev` flags. See `.env.example` for required variables.
