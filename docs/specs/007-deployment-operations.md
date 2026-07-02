# SPEC-007: Deployment & Operations

**Status:** draft
**Implements:** D1/D2/D10/D20/D21/D22/D28, `system-architecture.md` Layers 0 & 10
**Depends on:** SPEC-001 (DB), SPEC-006 (Kratos)

## 1. Purpose

Defines how HukukAI runs on the Hetzner VPS: the container topology, secrets workflow, reverse proxy/TLS, rate limiting, backups/restore, VPS hardening, health checks, CI/CD, and the helper distribution infra. Needed **before Slice 0** so the foundation is reproducible.

## 2. Topology (Docker Compose on one VPS)

Services (containers):
- `caddy` — reverse proxy, automatic TLS, coarse rate limiting, security headers.
- `web` — Next.js (SSR).
- `api` — HTTP API (modular monolith).
- `worker` — job-queue consumer (SPEC-008).
- `postgres` — Postgres 16 + pgvector (persistent volume).
- `pgbouncer` — transaction-mode pooling (RLS-safe, ADR-004).
- `kratos` (+ `kratos-migrate`) — identity (SPEC-006).
- `minio` *(or Hetzner Object Storage)* — S3-compatible blobs.
- `otel-collector` + lightweight logging (Grafana/Loki optional).

**Staging strategy (explicit):** `staging` is the **same Docker Compose file** with a different env/secrets set, run as a **separate Compose project on a separate (cheaper) VPS** — not a second project on the prod host (so staging load/outages never touch prod). Same images, same migrations, smaller resources.

**Slice-0 spike (#1 infra risk):** **PgBouncer transaction-mode + `SET LOCAL app.current_tenant` pinning** is validated locally through the `hukukai_app` PgBouncer alias: concurrent multi-tenant requests assert **zero tenant-context bleed** (ADR-004 / SPEC-001 §7). Keep this as a required CI gate because if pinning regresses, tenant isolation is broken. Tracked as launch-blocker T1.

**Availability & DR targets (single-node MVP):** no built-in HA; **RTO < 2h, RPO < 24h** for the pilot, met by D22 backups + a documented restore runbook. A **hot-standby replica VPS** with manual failover is the cheap insurance upgrade if a hearing-day outage risk is unacceptable — defer unless the pilot demands it.

**Dev vs prod Compose files (implemented):**

| | `docker-compose.dev.yml` | `docker-compose.prod.yml` |
|---|---|---|
| Postgres | `pgvector/pgvector:pg16`, hardcoded dev password | Same image, password via `${POSTGRES_PASSWORD}` (fail-fast) |
| PgBouncer | Included, port `6432` exposed to host | Included, port bound to `127.0.0.1:6432` |
| Kratos | `--dev --watch-courier`, debug logs, hardcoded DSN | No `--dev`, JSON logs at `info` level, DSN via `${KRATOS_DSN}` |
| Mail | **Mailpit** (`axllent/mailpit`) on `:8025`/`:1025` — dev-only mail catcher | Not included (use real SMTP via `${SMTP_CONNECTION_URI}`) |
| Ports | Exposed to `localhost` | Bound to `127.0.0.1` only |
| Secrets | Hardcoded dev values | Env vars with `:?` fail-fast guards |
| Config | `docker/kratos/kratos.yml` | `docker/kratos/kratos.prod.yml` (env-var substituted) |

Dev entrypoint: `run_dev.sh` (repo root) starts Docker infra, runs migrations + RLS lint, then launches Web (`:3000`), API (`:4000`), and worker as host processes via `bun`.

Prod entrypoint: `run_prod.sh` (repo root) manages the prod Docker stack (`start`/`stop`/`restart`/`logs`/`migrate`/`--check`). App services (Web, API, worker) still run as host processes; containerization of app services is deferred until the CI/CD image build pipeline is in place.

## 3. Secrets (D10)

- Secrets live in **SOPS-encrypted files** (age key held outside the repo) and/or **Docker secrets**; decrypted only on the host at deploy. The age private key is held by ops, never committed.
- Categories: DB creds, JWT signing keys (SPEC-006), object-store keys, LLM API keys (SPEC-004), SMS/email provider keys (SPEC-009), per-tenant data-encryption keys (envelope, D10).
- Rotation is a documented runbook; rotating a key updates the encrypted file + restarts the affected service.

## 4. Reverse proxy, TLS, rate limiting (D28)

- **Caddy** terminates TLS (auto-renew), sets HSTS/security headers, routes `/` → web, `/api` → api, Kratos public endpoints.
- **Coarse rate limit** per-IP at Caddy (login, upload, AI endpoints).
- **Fine rate limit** in the API: per-tenant + per-user **token buckets** on sensitive/expensive routes (auth, `ai.*`, `uyap.*`, uploads); exceeding returns `RATE_LIMITED` (SPEC-002). Buckets stored in Postgres or an in-process LRU at MVP scale.

## 5. Backups & DR (D22)

- **Postgres:** scheduled `pg_dump`/pgBackRest → **off-VPS** object storage (different provider/region), encrypted; daily full + WAL/incremental where feasible; retention policy configured.
- **Object storage (blobs):** versioning + lifecycle; periodic replication off-VPS.
- **Secrets/keys:** recovery procedure documented (losing the age key or per-tenant data keys = unrecoverable data; treat as P0).
- **Restore drill:** a scheduled, **tested restore** into a scratch environment (an untested backup is not a backup). On a single-node MVP, backups are the primary safety net — uptime expectations are set accordingly.

## 6. VPS hardening

- SSH keys only (no passwords), non-root deploy user, firewall (only 80/443 public; DB/worker/Kratos not exposed), automatic security updates, fail2ban, minimal packages.
- Containers run as non-root; least-privilege DB role (no superuser/BYPASSRLS for the app, ADR-004).
- Full-disk encryption on the VPS volume.

## 7. Health checks & observability (D20)

- `health.ping` (liveness) + `health.check` (readiness: DB, object store, Kratos, queue reachable) — structured `HealthStatus`.
- Compose healthchecks gate startup order (DB → migrate → api/worker).
- OpenTelemetry traces/metrics → collector; **Sentry** for errors; structured logs with `tenant_id`/`request_id`, **never PII in logs**. Audit stream is separate + immutable (SPEC-001 §6.9).

## 8. CI/CD (D21)

- **GitHub Actions:** typecheck, lint (Biome), unit + **tenant-isolation tests** (ADR-004) + **contract-parity** (SPEC-002) + **AI eval gate** (SPEC-004 §11b) + **RLS-coverage lint** (SPEC-001 §7), build images, push to registry.
- Deploy: SSH/registry-pull on the VPS, `docker compose up -d` with health-gated rollout; DB migrations run as a one-shot before `api`/`worker` start.
- Trunk-based; tags/releases for the helper.

## 9. Helper distribution (cross-ref SPEC-003 §11b)

- Build + **sign** helper artifacts (Windows EV Authenticode; macOS Developer ID + notarization) in CI.
- Publish a **signed update manifest** + artifacts to a public bucket; the helper verifies signatures and hashes before applying, with auto-rollback on a failed post-update health check. `stable`/`beta` channels; server-side minimum-version enforcement.

## 10. Acceptance criteria (testable)

1. `docker compose up` on a clean VPS yields a working stack (web, api, worker, db, pgbouncer, kratos, object store, caddy/TLS).
2. No secret is present in plaintext in the repo or image layers; SOPS-decrypt happens only on host.
3. DB and Kratos are unreachable from the public internet; only 80/443 are open.
4. A scheduled backup runs and a **restore into a scratch env reproduces the data**.
5. CI fails on a tenant-isolation, contract-parity, RLS-coverage, or AI-eval regression.
6. Exceeding a per-tenant AI rate limit returns `RATE_LIMITED`.
7. A signed helper update applies; a corrupted/altered artifact is rejected; a failed update rolls back.

## 11. Open questions

- Object storage: Hetzner Object Storage vs self-hosted MinIO (cost/ops trade-off).
- Off-VPS backup destination (second provider/region for true offsite).
- Email + SMS providers (SPEC-009) — EU email; Turkish SMS gateway choice.
- When to introduce IaC (Terraform) — recommended at the cloud migration, not before.
