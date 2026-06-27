# apps/api

The system of record. **Architecture: Layer 3** (`docs/architecture/system-architecture.md`, D11/D12), plus the home of Layer 4 domain logic.

## Role

A **modular monolith**: one deployable composed of bounded-context modules (`identity`, `matters`, `documents`, `uyap`, `ai`, `kararlar`, `finance`, `audit`). A separate **worker** process (same codebase, different entrypoint) consumes a **Postgres-backed job queue** for slow work (OCR, UYAP jobs, AI runs) — swappable to SQS/PubSub on cloud migration. The API owns all canonical case/enforcement data; the native helper and browser do not (ADR-001).

## Decisions that bind this app

- **Multi-tenancy = Postgres RLS** (ADR-004). Every tenant-owned table has `tenant_id` + an RLS policy; each request sets `SET LOCAL app.current_tenant`. The app DB role is **unprivileged** (no BYPASSRLS). A migration check fails any unguarded table.
- **Contract-first** (D11): request/response shapes live in `@hukukai/contracts`; a parity test keeps them in sync with handlers.
- **Outbox → SQS** for async + cross-module events (D12); one uniform **job model** for UYAP/OCR/AI (status, attempts, retry, audit).
- **Money is bigint kuruş + append-only ledger** (ADR-007). Never float.
- **Append-only audit** written in the same transaction as the action (L1).
- **AI data flow** obeys ADR-005: public (kararlar) vs private (case docs) split; PII masking before any external LLM call.

## Current state

Scaffold: `Bun.serve` exposing `/health` and `/dashboard` (mock). No DB, auth, or RLS yet.

## Next (per roadmap Slice 0–1)

Self-managed Postgres + RLS + migrations, self-hosted auth boundary, audit writer, then dava-core CRUD modules.
