# SPEC-008: Job Queue & Worker

**Status:** draft
**Implements:** D2/D12 (Postgres-backed queue, worker split), `system-architecture.md` Layer 3
**Depends on:** SPEC-001 (`job`, `uyap_artifact`)

## 1. Purpose

Defines the shared job/worker machinery that every long/async operation runs on: lifecycle, enqueue, retries/backoff, dead-letter, stuck-job detection, concurrency, and cancellation. UYAP jobs, document processing, AI runs, exports, and backups are all specializations of this one mechanism.

## 2. Decision

A **Postgres-backed queue** using **Graphile Worker** — no extra infra at MVP, transactional with business writes (outbox), and swappable to SQS/PubSub at cloud migration behind a `Queue` interface. Graphile's internal tables handle queue mechanics (locking, retries, backoff); the SPEC-001 `job` table is the business-facing record (RLS, audit, user confirmation).

## 3. Job lifecycle

```
draft ─▶ queued ─▶ running ─▶ succeeded
            │         │  └─────▶ failed ──(retry)──▶ queued
            │         └────────▶ awaiting_user ──(confirm)──▶ running
            └─(cancel)─▶ cancelled
```
- States mirror SPEC-001 `job_status`. `awaiting_user` is for confirmation-gated jobs (UYAP, ADR-002).
- A job is created in the **same transaction** as the action that needs it (outbox), so no lost/orphaned jobs.

## 4. Enqueue & dispatch

- `enqueue(kind, payload, { tenantId, matterId?, requiresUserConfirmation?, idempotencyKey? })` → `jobId`.
- **Idempotency:** an `idempotencyKey` dedupes duplicate enqueues (e.g. double-clicked upload).
- The worker picks jobs with `SET app.current_tenant` to the job's tenant (RLS-correct, ADR-004) — jobs never cross tenants.
- Handlers are registered per `kind`; unknown kinds dead-letter.
- **Two-phase outbox (§10.4):** when a job must be atomic with a business write, the caller uses `enqueueInTx(tx, params)` to insert the `job` row inside their existing transaction (which already has tenant context set). After the transaction commits, the caller calls `dispatchToGraphile(jobId, kind, tenantId, payload)` to enqueue the Graphile task. If Graphile enqueue fails, the job row remains in `queued` status and a sweeper can re-dispatch it. The standalone `enqueue(params)` function is a convenience wrapper that creates its own transaction + dispatches — suitable for fire-and-forget jobs that don't need outbox atomicity.

## 5. Retries & backoff

- Per-kind config: `maxAttempts`, base delay, **exponential backoff + jitter**, max delay cap.
- Errors classify as `transient` (retry) vs `permanent` (stop → `failed`). UYAP `UYAP_SESSION/CHALLENGE/LAYOUT` are transient-but-needs-user or permanent per case (SPEC-003 §11).
- On each failure: increment `attempts`, store `error`, schedule next run; when `attempts ≥ maxAttempts` → **dead-letter** (`failed` + `dead_letter=true`).

## 6. Dead-letter & replay

- Dead-lettered jobs are visible in an ops/admin queue with the last error.
- **Replay:** an authorized user (or ops) can re-queue a dead-lettered/failed job; replay resets attempts and is audited. Confirmation-gated jobs re-enter `awaiting_user`.

## 7. Stuck-job detection

- A job `running` past a per-kind **lease/timeout** (no heartbeat) is considered stuck; a reaper returns it to `queued` (if safe/idempotent) or `failed`. Handlers must be **idempotent** so a re-run is safe.
- Heartbeats: long handlers (OCR/AI/UYAP) periodically extend their lease + write progress.

## 8. Concurrency & fairness

- Global worker concurrency cap + **per-kind** caps (e.g. limit concurrent AI runs to control cost; limit UYAP jobs per session).
- **Per-tenant fairness:** no single tenant starves others (round-robin / per-tenant in-flight cap), important once multi-tenant.

## 9. Cancellation

- `job.cancel(jobId)` sets a cancel flag; a cooperative handler checks it at safe points and stops, cleaning up; state → `cancelled`. Mirrors the streaming-cancel need from earlier design (AI/long ops).

## 10. Validation rules & invariants

1. Every job is tenant-scoped; a handler runs under its job's tenant context (RLS).
2. Handlers are idempotent (safe to re-run after a stuck-job reset).
3. A `requires_user_confirmation` job cannot enter `running` without `confirmed_by_user_id` (SPEC-001 §6.8, ADR-002).
4. Enqueue + the originating business write commit atomically (outbox).
5. Exhausted retries dead-letter (never silently vanish); replay is audited.

## 11. Acceptance criteria (testable)

1. A transient-failing handler retries with backoff up to `maxAttempts`, then dead-letters.
2. A duplicate enqueue with the same `idempotencyKey` produces one job.
3. A worker killed mid-job leaves a stuck job that the reaper requeues; the idempotent handler completes correctly on re-run.
4. A confirmation-gated job cannot run without confirmation.
5. Per-kind concurrency caps are respected under load; no tenant starves others.
6. `job.cancel` stops a long handler at a safe point and cleans up.
7. Jobs never read/write another tenant's rows.

## 12. Open questions

- ✅ **Graphile Worker** chosen — lighter footprint, built-in exponential backoff, cron scheduling, higher throughput on a single VPS. The `job` table (SPEC-001) remains the business-facing record (RLS, audit, user confirmation); Graphile's internal tables handle queue mechanics. Swap path to pg-boss preserved via the `Queue` interface.
- Where the ops/dead-letter UI lives (admin area vs separate tool).
- Per-kind concurrency/lease defaults — tune with real OCR/AI/UYAP timings.
