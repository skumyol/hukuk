# HukukAI — Web-First Turkish Legal Practice ERP + AI Workspace

**Positioning:** EU-hosted (Hetzner), web-first practice ERP for Turkish law offices, with a native helper for UYAP portal-assist, e-signature handoff, local files, OCR, and optional local AI.

**Current readiness:** Slice 0 (Foundation) is **nearly complete** — Docker/Drizzle/RLS/Kratos/RBAC/audit/Graphile are implemented with refresh-token storage, RLS-safe auth bootstrap functions, idempotent RLS policy SQL, and queue outbox helpers. Fast unit/contract tests are split from DB-backed RLS/PgBouncer tests, and CI has a dedicated infra job for those checks plus an AI eval gate job. SOPS secrets config + decrypt script, Caddy reverse proxy with TLS/security headers/per-IP rate limiting, per-tenant API token-bucket rate limiter (8 tests), backup script with S3 upload + retention, restore-drill script with verification, cron template, health check readiness probe (DB + Kratos + Graphile queue), staging docker-compose + run script, and ops runbooks (backup/restore, VPS hardening, incident response) are implemented. Remaining blockers before real tenant data: age key generation on prod VPS, staging VPS provisioning, EV code-signing certificate purchase, and legal/lawyer sign-offs remain open in `docs/product/launch-blockers.md`. Backup/DR scheduled execution (Graphile Worker cron + audit events + `backup.status` API) and KVKK compliance (tenant export, crypto-shred, retention policy CRUD + sweep) are implemented. **Production hardening (Mode 1 → Mode 2 transition):** consent management API (`consent.list/grant/revoke` with audit events), processing basis management API (`processing_basis.list/create/revoke` with audit events), NER quality benchmark suite (10 golden cases covering all structured PII types, 14 tests), production config validator (startup env check for non-stub providers, Mode 2 blocking detection via `KVKK_MODE=2`/`PRODUCTION_MODE=true`), and deadline risk band classification bugfix (calendar-day based) are implemented. Mock dashboard/web scaffold data is development-gated behind `ENABLE_MOCK_DATA=true`. Slices 1–4 are substantially implemented: dava core ERP with full CRUD and web UI, document ingestion pipeline with OCR/chunking/embeddings/viewer, kararlar with Yargı MCP and ToolValidator, AI workspace with masking/verification/eval/streaming, deadline engine v0, notifications/calendar, CSV import, dilekçe templates with CRUD and export, risk level + structured schema DB migration (pgEnums, `riskLevel`/`schema`/`status`/`reviewingLawyer`/`reviewedAt` columns, 5 MVP system templates seeded as `lawyer_review_pending`), and audio transcription with stub Whisper. **Slice 5A (UYAP Bridge)** is implemented: secure loopback WebSocket bridge on 127.0.0.1 with Origin allowlist + Host validation, single-use pairing tokens (60s TTL, IP rate-limited), session registry with 30-min idle timeout, UYAP job CRUD with confirmation requirement for send operations, job event receiver (API as audit authority), helper discovery via HTTP probe, pairing UI, UYAP İşleri page with job queue and confirmation, command stubs (uyap.queryFile read-only, uyap.prepareSend confirmation-required), and tests across contracts/bridge security/session/pairing. T7 launch-blocker cleared. **UETS ingestion** is implemented: uets.scanInbox + uets.fetchTebligat command stubs, uets.ingest API endpoint creating needs_review deadlines (source=uets) + documents (source_kind=uets) + uyap_artifacts, UETS inbox UI with scan/fetch. **Slice 5B (UYAP Workbench)** is implemented: UETS ingestion, artifact promotion (helper upload + `uyap.artifact.promote` endpoint), signed release + auto-update channel (`release-helper.sh` packaging, `updates/checker.ts` with manifest signature verification), real UYAP portal automation via hybrid Chrome MV3 extension + native messaging host (6 page adapters, `ExtensionPortalAutomation`, sync-review diff engine + web panel, fixture tests), and MFA enforcement for `uyap_job:confirm` (`mfa_verified` JWT claim). **Observability** (D20) is implemented: `otel.ts` module with OpenTelemetry NodeSDK (OTLP trace/metric exporters, BatchSpanProcessor, PeriodicExportingMetricReader), Sentry init with PII scrubbing (headers/cookies/data deletion, extra-field key-pattern redaction, network-error ignore list), tracer/span helpers (`startSpan`, `withSpan`, `withSpanAsync`), env-gated (dev=console, prod=OTLP collector).

---

## 1. Product Thesis

The primary product is a **multi-tenant web ERP** for Turkish lawyers, with dava yönetimi as the core and icra as a secondary, additive phase. It competes with DavaProWeb/İcraPro-style products on operational depth while exceeding them with verified AI document intelligence.

The product wins by combining:

- **Practice ERP:** matters, parties, assignments, deadlines, hearings, fees, expenses, reports (enforcement files modeled but dormant until the icra phase).
- **UYAP workbench:** user-driven portal assist through a native helper, not unsupported credential storage.
- **AI workspace:** source-linked legal QA, missing-document checks, petition/talep drafting, and claim verification.
- **Compliance posture:** EU-hosted SaaS, per-tenant audit, KVKK processing/transfer basis recorded per sensitive operation, PII masking before external inference, and local helper for sensitive workflows. Açık rıza is supported where required, but it is not the only legal basis; standard contracts / safeguards must be modeled where applicable.

**Infrastructure stance:** the MVP runs on a single cheap **Hetzner VPS** (EU, low latency to Turkey) with self-managed Postgres and **hosted LLM API endpoints**. A managed-cloud migration (AWS or GCP) is a planned later step once the product is validated; the architecture is kept migration-ready, not cloud-coupled.

## 2. Architecture

```
apps/web                 Next.js web ERP, primary user interface
apps/api                 API/service skeleton, tenant-aware system of record
apps/native-helper       Electron/native companion for local OS + UYAP-adjacent tasks
packages/domain          Shared business vocabulary and entity types
packages/contracts       API/RPC contracts shared by web/api/helper
packages/ui              Shared design tokens and primitive components
packages/config          Shared TypeScript/quality config
docs/                    Product, architecture, engineering decisions
DESIGN.md                Product interface principles and UI design tokens
```

### System-of-record decision

The system of record is the cloud API/database layer, not local SQLite. The native helper never owns canonical case/enforcement data. It performs local actions and reports verified artifacts back to the API.

### Native helper responsibilities

- UYAP portal-assist jobs under the user's own session.
- E-signature/mobile-signature handoff.
- Local folder/file selection and hashing.
- Local OCR/extraction when needed.
- Optional local model inference for sensitive drafting.

### API responsibilities

- Tenant, user, role, permission, package limits.
- Matter/case/enforcement portfolio records.
- Documents, extracted text, citation spans, AI verification records.
- UYAP job queue, artifacts, failures, retries, and human confirmations.
- Financial records: payments, expenses, collections, balances.
- Audit log and compliance ledger.

## 3. Core Domain Model

Initial skeleton entities:

- `Tenant`, `User`, `Role`, `Permission`
- `Client`, `Matter`, `EnforcementFile`
- `Party`, `Debtor`, `Creditor`
- `Document`, `DocumentVersion`, `CitationSpan`
- `Task`, `Deadline`, `Hearing`
- `Payment`, `Expense`, `Collection`
- `Job` (unified async backbone), `UyapArtifact`
- `AiRun`, `AiCitation`, `AiVerification`
- `AuditEvent`

## 4. MVP Slices

0. **Foundation:** nearly complete — Postgres/Drizzle/RLS/Kratos/RBAC/audit/Graphile are implemented with refresh tokens, auth bootstrap functions, queue helpers, and idempotent RLS SQL. Fast tests and DB-backed tests are separated; the DB gates require Docker/Postgres/PgBouncer. SOPS secrets config + setup/verify scripts, Caddy reverse proxy with TLS/security headers/per-IP rate limiting, per-tenant API token-bucket rate limiter (8 tests), backup script with S3 upload + retention, restore-drill script with verification, cron template, health check readiness probe (DB + Kratos + Graphile queue), staging docker-compose + run script + deploy/verify scripts + CI workflow, code-signing verification + release CI workflow, and ops runbooks (backup/restore, VPS hardening, incident response) are implemented. Remaining blockers: age key generation on prod VPS, staging VPS provisioning, EV code-signing certificate purchase, and legal sign-offs. Backup/DR scheduled execution and KVKK compliance (export, crypto-shred, retention) are implemented.
1. **Dava ERP core:** clients, matters, parties, court files, hearings, deadlines, tasks, notes, basic finance ledger.
2. **Avukat dashboard UI:** operations panel, matter workspace, deadlines, hearings, documents, UYAP jobs, AI workspace, reports, and settings per `docs/product/avukat-dashboard-ui-plan.md` and SPEC-018.
3. **Documents:** UDF/PDF/DOCX import, OCR extraction, normalized text, citation spans, viewer.
4. **Kararlar / mevzuat:** public legal source search, freshness/version stamping, precedent pinning.
5. **AI workspace:** only after retrieval, masking, provider routing, verification, and eval gate exist.
6. **UYAP workbench:** native helper handshake, user-confirmed job model, artifact upload, failure replay — **implemented** (Slice 5A bridge + Slice 5B workbench: UETS ingestion, artifact promotion, signed updates, portal automation via Chrome extension + native messaging, MFA enforcement).
7. **Compliance & reporting:** KVKK rights (tenant export + crypto-shred + retention/legal-hold — implemented), restore drill (implemented), operational reports (todo).

## 5. Guardrails

- No background UYAP credential harvesting.
- Every UYAP-affecting action is user-confirmed and auditable.
- Cloud AI on private data requires a recorded lawful basis and policy version; explicit consent is recorded when used, but transfer safeguards/standard contracts must also be representable.
- Drafts that include unmasked sensitive party data can be forced through local helper AI.
- AI answers must carry citations and verification status; unsupported claims are rejected or marked.
- Every sensitive action writes an `AuditEvent`.
- UYAP/UETS/AI-created legal facts and deadlines start as `needs_review`; an avukat confirms before they become binding workflow items.

## 6. Immediate Engineering Priorities

- Keep one active scaffold under `hukukai/`; do not treat the mock dashboard/helper as production readiness.
- Finish the development blockers before Slice 1: keep CI split green, keep mock data gated, and wire auth/session/RBAC/audit into the first real business routes.
- Track pilot/go-live gates separately: secrets handling, prod deploy/ops, restore drill, KVKK/legal sign-offs, staging, and no unguarded mock paths before real tenant data.
- Keep PgBouncer transaction-mode `SET LOCAL app.current_tenant` in the DB-backed CI job.
- Continue the Slice 1 vertical path: `dashboard.summary` is DB-backed under tenant RLS and wired to the web dashboard through a server-side adapter; minimal `/login`, logout cookie flow, and route protection exist; Client/Matter/Party/CourtFile/Hearing/Deadline/Task add-or-create + list APIs exist with audit writes; `/davalar`, `/sureler`, and `/durusmalar` now consume their core list/create-or-add APIs; the matter workspace (`/davalar/[matterId]`) is wired to live API data with tabs for Özet, Süreler, Duruşmalar, Taraflar, Mahkeme Dosyaları, Görevler, Notlar, and Finans; update/remove lifecycle endpoints (soft-delete with legal-hold guard) exist for all core entities; Notes API (`note.add`, `note.list`) is implemented; Fee/Expense ledger (bigint kuruş, append-only entries, derived balance) is implemented with `ledger.account.create`, `ledger.entry.add`, `ledger.entry.list`, and `ledger.balance` endpoints. Notifications + calendar (SPEC-009) are implemented: in-app notification list/mark-read, per-user preferences (in-app/email/SMS/digest), calendar token create/revoke, and iCal feed endpoint (`/calendar/{token}.ics`) with VEVENTs for hearings + deadlines and VALARM reminders. Contract-first RPC types (D11) are implemented: Zod request schemas for all 30+ methods, route registry, dispatcher-level Zod validation, and contract-parity test. Modular-monolith API + worker split (D12) is implemented: Graphile Worker with enqueueInTx/dispatchToGraphile outbox pattern, idempotency dedup, per-kind config (maxAttempts/concurrency/lease), stuck-job reaper, outbox sweeper, job lifecycle APIs (list/get/cancel/confirm), heartbeat, dead-lettering, and confirmation gate. SPEC-013 deadline engine v0 is implemented (compute API, holiday calendar with iCal sync, UI compute panel, 22 versioned rules, 42 tests, 20 lawyer-review scenarios scaffolded). SPEC-012 agent tool integration is implemented (ToolValidator, Yargı MCP client, mevzuat provider, pinned precedents). SPEC-004 masking preview & avukat consent is implemented (`ai.mask.preview` route). SPEC-014 template prompt architecture + export pipeline is implemented (3-layer prompts, DOCX/PDF/UDF export, CRUD APIs). Next: money calculators/admin UI in separate slices, reranker adapter integration, production provider configuration, and Slice 5 (UYAP workbench) when helper handshake is ready.
- Implement auth/session/RBAC/audit before storing real matter data.
- Replace mock contracts with Zod/typed RPC schemas and contract-parity tests — done: Zod request schemas for all 30+ methods, route registry mapping method→schema+permission+HTTP method, dispatcher-level Zod pre-validation, and contract-parity test asserting API routes match the registry (D11, SPEC-002 §9).
- Build the web UI against root `DESIGN.md`, `docs/product/avukat-dashboard-ui-plan.md`, and SPEC-018; `/` is the authenticated operation panel, not a landing page or chat-first screen.
- Build SPEC-013 **deadline engine v0 first** from the lawyer-draft rules in `docs/product/avukat-gorusme-sure-hesaplama.md`: versioned deadline rules, holiday calendar, pure compute API, separate persist-as-needs-review action, structured override assumptions, and fixture tests. **Status:** deadline engine v0 is implemented — versioned legal deadline rules seeded (22 rules: 15 original HMK/CMK/İYUK/İİK + 7 new İYUK administrative justice), pure date-math engine with trigger-day exclusion, weekend/holiday rollover, judicial vacation policies (HMK/İYUK/CMK/İİK), compute API with `deadline.compute`/`deadline.createFromComputation`/`deadline.override`/`legalRule.list`/`holiday.list` routes, minimal UI compute panel, 29 engine tests + 14 contract schema tests (10 new İYUK fixture tests covering trigger, vacation extension, holiday rollover). Turkish official holidays for 2025-2026 seeded (36 entries: fixed holidays, religious holidays per Diyanet calendar, judicial vacation markers). iCal-based holiday sync via Graphile Worker (`holiday_sync` system-level job, weekly scheduling, `POST /api/holiday.sync` manual trigger, pure iCal parser with 10 tests). 20 lawyer-review scenarios scaffolded in `deadline-scenarios.ts` (10 İYUK + 5 HMK + 2 CMK + 3 IIK). Money calculators come later.
- Scaffold SPEC-014 template metadata from `docs/product/dilekce-sablonlari.md`, but keep HukukAI system templates in `lawyer_review_pending` until final sample and activation gates are complete. Do not bundle templates into the deadline v0 task. SPEC-014 gap analysis identified missing concepts now reflected in the spec: risk levels, structured `schema` JSONB, template status lifecycle, reviewer metadata, deterministic validator layer, prompt architecture, template CRUD APIs, DOCX/PDF/UDF export pipeline, and optional competitor research crawler. **Status:** prompt/template/export implementation work is in place, and Turkish-lawyer MVP/risk/activation answers now approve the `document_template` DB migration for `riskLevel`, `schema`, `status`, `reviewingLawyer`, and `reviewedAt`. System-template activation remains blocked until 3-5 anonymized samples per MVP template, validator tests, UYAP/export tests, and versioned lawyer metadata are complete. Ödeme emrine itiraz and işçilik alacağı are split; the default MVP is litigation-focused with işçilik alacağı as item 5, while ödeme emrine itiraz becomes an icra quick-form path or icra-heavy MVP alternative.
- Do not ship AI features until masking, provider routing, verification, and SPEC-017 eval gates are executable. **Status:** masking gateway (two-stage regex + Ollama NER), provider routing with region enforcement, citation/claim verification with Turkish number parsing, eval harness with real pipeline execution and CI gate, streaming via SSE, audit events, and matter AI page are implemented. Masking preview & avukat consent step (SPEC-004 §6c) is implemented — `ai.mask.preview` route returns PII types/counts, masked text, confidence, and routing hint. Reranker adapter is implemented — `OllamaRerankerProvider` using bge-reranker-v2-m3 via Ollama `/api/embed` with sigmoid-normalized cross-encoder scoring, graceful fallback to RRF ordering, wired into centralized provider registry (`RERANKER_PROVIDER=ollama`). Remaining: production provider configuration.
- Use docs as source of truth (see `docs/00-index.md` for the full map):
  - **Canonical architecture:** [`docs/architecture/system-architecture.md`](docs/architecture/system-architecture.md) — bottom-to-top decisions D1–D33. This plan is the product thesis; the architecture doc is the technical source of truth.
  - **Decisions:** `docs/decisions/ADR-001` … `ADR-007`.
  - **Product:** `docs/product/competitive-brief.md`. **Repo:** `docs/engineering/repo-structure.md`.

## 7. Source-of-Truth Hierarchy

```
plan.md (this file)                        ← product thesis, scope, slices
  ↓ refines into
docs/architecture/system-architecture.md   ← canonical technical architecture (D1–D33)
  ↓ each decision expands into
docs/decisions/ADR-00X.md                  ← one decision per file
  ↘ supported by
DESIGN.md · docs/product/avukat-dashboard-ui-plan.md · docs/product/competitive-brief.md · docs/engineering/repo-structure.md
```

When this plan and the architecture doc disagree on a technical decision, **the architecture doc wins** and this plan is updated to match.
