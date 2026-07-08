# HukukAI — Documentation Index

Single entry point for all project documentation. **Start at the top, follow the hierarchy.**

## Current implementation status

The repository is at **scaffold + active implementation** maturity. The active code under `hukukai/` builds and typechecks. Slice 0 (Foundation) is nearly complete: Docker/Drizzle/RLS/Kratos/RBAC/audit/Graphile are implemented with refresh-token storage, RLS-safe auth bootstrap functions, idempotent RLS policy SQL, and queue outbox helpers. Remaining Slice 0 blockers: age key generation on prod VPS, staging VPS provisioning, EV code-signing certificate purchase. SOPS secrets config + setup/verify scripts, Caddy reverse proxy with TLS/security headers/per-IP rate limiting, per-tenant API token-bucket rate limiter, backup/restore scripts, cron template, health check readiness probe, staging docker-compose, and ops runbooks are implemented. OpenTelemetry + Sentry observability module (`otel.ts`) is implemented — NodeSDK with OTLP trace/metric exporters, Sentry init with PII scrubbing, tracer/span helpers, env-gated. Fast unit/contract tests are separated from DB-backed RLS/PgBouncer tests; the DB gates run in the infra-backed CI job and require Postgres/PgBouncer locally. Dev and prod Docker Compose files are split (`docker-compose.dev.yml` with Mailpit, `docker-compose.prod.yml` with env-based secrets and `127.0.0.1`-bound ports), orchestrated by `run_dev.sh` (infra + Web + API + worker) and `run_prod.sh` (start/stop/restart/logs/migrate/--check). Slice 1 (Dava Core) is substantially implemented: contract-first RPC types with Zod schemas and route registry, modular-monolith API + Graphile Worker, real dashboard API, full CRUD for all core entities with soft-delete and legal-hold guard, notes, fee/expense ledger, deadline engine v0 (22 rules, 42 tests, 20 lawyer-review scenarios), notifications + calendar, SSE real-time updates, CSV data import, and web UI consuming live APIs. Slice 2 (Documents) is implemented: UDF/PDF/DOCX extraction, OCR adapter, Turkish legal chunking, pgvector embeddings, PDF.js viewer with citation deep-links, audio transcription with stub Whisper. Slice 3 (Kararlar) adapter boundary implemented: Yargı MCP client adapter with stub/dev plus real stdio and streamable HTTP MCP transports, official gov.tr mevzuat PDF provider with freshness guard and article extraction, pinned_precedent table with RLS, ToolValidator safety layer, 6 API routes with contracts. Slice 4 (AI Workspace) is substantially implemented: two-stage PII masking (regex + Ollama NER), masking preview & avukat consent, provider routing with region enforcement, citation/claim verification with Turkish number parsing, eval harness with real pipeline execution and CI gate, SSE streaming (single-turn; multi-turn streaming pending — D33), audit events for all AI actions, matter AI chat page, dilekçe template CRUD + 3-layer prompt architecture + DOCX/PDF/UDF export pipeline + risk level & structured schema DB migration (`template_risk_level`/`template_status` pgEnums, `riskLevel`/`schema`/`status`/`reviewingLawyer`/`reviewedAt` columns, 5 MVP system templates seeded as `lawyer_review_pending`). Slice 5A (UYAP Bridge) is implemented: contracts, pairing endpoints, UYAP job CRUD, native helper WebSocket bridge with origin/token validation, web frontend with helper discovery + job queue + confirmation. Slice 5B (UYAP Workbench) is implemented: UETS ingestion, artifact promotion, signed release + auto-update channel, MFA enforcement for `uyap_job:confirm`, and **real UYAP portal automation via hybrid browser extension + native helper** — Chrome MV3 extension (`apps/uyap-extension/`) with 6 page adapters (session detector, case detail, case search, hearings, documents, submission), Chrome Native Messaging host with 4-byte length-prefixed stdio protocol, `ExtensionPortalAutomation` implementing `PortalAutomation` interface, sync review diff engine, web `SyncReviewPanel` with approve/reject flow, 5 fixture HTML pages + 31 portal tests. Slice 6 (Polish & Compliance) is implemented: reporting (deadline risk, staff workload, client portfolio), KVKK tenant export/shred/retention, OpenTelemetry observability, backup/DR with restore drill, production hardening (consent + processing basis CRUD APIs, NER quality benchmark, production config validator with startup blocking). Tests across the codebase (see CI for current counts).

**The system operates in two modes (ADR-005 §"Phased compliance"):**
- **Mode 1 — Development / non-compliant (current):** stub providers, PII masking gateway implemented (regex + NER via Ollama or OpenRouter, Mode 1 level), processing-basis gate enforced (Mode 1 level), region routing enforced. The full pipeline works end-to-end with mock data. All compliance interfaces (adapter pattern, hosting classifications, audit structures) are designed and coded. Consent and processing basis CRUD APIs are implemented (`consent.list/grant/revoke`, `processing_basis.list/create/revoke`) with audit events, enabling Mode 2 enforcement against real `processing_basis_record`/`consent_record` rows. NER quality benchmark suite implemented (10 golden cases covering all structured PII types). Production config validator implemented (startup env check for non-stub providers, Mode 2 blocking detection, startup refuses to start on blocking issues).
- **Mode 2 — Production / KVKK-compliant (before real tenant go-live):** real providers with region routing, PII masking gateway, processing/transfer-basis enforcement, consent records, full audit trail. Consent + processing basis management APIs implemented. Production config validator detects blocking issues at startup (`KVKK_MODE=2` or `PRODUCTION_MODE=true`) and exits with code 1. NER provider supports `ollama` (local, KVKK-safe) and `openrouter` (cloud). Transition is gated by `product/launch-blockers.md` (L1–L8).

It is **not production-safe** yet: age key generation on prod VPS, staging VPS provisioning, EV code-signing certificate purchase, and lawyer-approved deadline scenarios remain open. NER quality benchmark and production config validation are implemented. Slice 6 (Polish & Compliance) is implemented: reporting (deadline risk, staff workload, client portfolio), KVKK tenant export/shred/retention, OpenTelemetry observability, backup/DR. Mock scaffold data is development-gated behind `ENABLE_MOCK_DATA=true`. Treat the specs below as the build contract and `product/launch-blockers.md` as the go-live gate.

## Read in this order

| # | Document | What it is |
|---|----------|------------|
| 1 | [`../plan.md`](../plan.md) | **Product thesis** — vision, positioning, scope, MVP slices. EU-hosted (Hetzner) web-first Turkish legal platform; dava yönetimi primary, icra secondary. |
| 2 | [`../DESIGN.md`](../DESIGN.md) | **Product interface principles** — visual language, tokens, layout rules, component behavior. |
| 3 | [`architecture/system-architecture.md`](architecture/system-architecture.md) | **Canonical technical architecture** — bottom-to-top, **decisions D1–D33**. The technical source of truth. |
| 4 | [`decisions/`](decisions/) | **ADRs** — one decision per file (table below). |
| 5 | [`specs/README.md`](specs/README.md) | **Buildable specs** (SPEC-001–018) — schemas, contracts, protocols, screen contracts + acceptance criteria. Full list there; summary below. |
| 6 | [`product/`](product/) | Competitive brief, feature parity, **launch blockers**, lawyer intake forms, template catalog. |
| 7 | [`engineering/repo-structure.md`](engineering/repo-structure.md) | Doc tree + code tree + conventions. |

Frontend implementation status for the backend-agnostic web scaffold is tracked in [`product/frontend-implementation-status.md`](product/frontend-implementation-status.md).

Code ownership for every SPEC-001..018 is tracked in `hukukai/packages/contracts/src/spec-map.ts` and checked by `hukukai/packages/contracts/src/index.test.ts`.

## Architecture Decision Records

| ADR | Decision | Status |
|-----|----------|--------|
| [ADR-001](decisions/ADR-001-web-first-native-helper.md) | Web-first product with native helper | Accepted |
| [ADR-002](decisions/ADR-002-uyap-portal-assist.md) | UYAP portal-assist boundaries; `portal_assist` (MVP) + `kurumsal_ws` (enterprise) | Accepted |
| [ADR-003](decisions/ADR-003-helper-web-bridge-security.md) | Native helper ↔ web bridge security (loopback, origin+token) | Accepted |
| [ADR-004](decisions/ADR-004-multitenancy-rls.md) | Multi-tenancy via PostgreSQL Row-Level Security | Accepted |
| [ADR-005](decisions/ADR-005-ai-provider-dataflow-kvkk.md) | AI provider adapter (Mistral OCR EU, OpenRouter LLM/Voice), data flow & KVKK | Accepted (1 sign-off) |
| [ADR-006](decisions/ADR-006-data-residency.md) | Data residency (EU/Hetzner default + TR-resident enterprise tier) | Accepted (sign-off pending) |
| [ADR-007](decisions/ADR-007-money-and-ledger.md) | Money & ledger model (bigint kuruş, append-only ledger) | Accepted |

> Architecture decisions **D1–D33** live in `architecture/system-architecture.md` (D1–D22 = foundation layers; D23–D33 = product-surface & operational: auth, notifications, calendar, real-time, viewer, rate limiting, mobile, onboarding, legal computation, audio, context graph).

## Specs at a glance (full table in [`specs/README.md`](specs/README.md))

| # | Spec | Status |
|---|------|--------|
| 001 | Data model & RLS (keystone) | active |
| 002 | API contract — dava core | active |
| 003 | UYAP helper bridge (+ kurumsal_ws mode) | active (extension mode implemented) |
| 004 | AI workspace (RAG, masking, rerank, verify, eval) | active |
| 005 | Document ingestion (UDF, OCR adapter, chunking) | active |
| 006 | Auth & identity (Ory Kratos) | active |
| 007 | Deployment & operations (Compose, secrets, backups, CI) | active |
| 008 | Job queue & worker (Graphile Worker) | active |
| 009 | Notifications & calendar | active |
| 010 | Document viewer (PDF.js) & real-time SSE | active |
| 011 | Tenant onboarding & data import | active |
| 012 | Agent tools & MCP (Yargı MCP, ToolValidator) | active |
| 013 | Deadline (süre) engine & legal calculators | active (lawyer approval pending) |
| 014 | Document templates (dilekçe) | active (lawyer review pending) |
| 015 | Audio transcription (Whisper) | active |
| 016 | UYAP Kurumsal Web Servisi (enterprise) | deferred |
| 017 | AI evaluation harness | active |
| 018 | Avukat dashboard UI | active |

## Source-of-truth rule

```
plan.md  →  architecture/system-architecture.md  →  decisions/ADR-00X.md  →  specs/SPEC-0XX.md
(thesis)        (technical truth, D1–D33)              (one decision each)      (buildable detail)
```

If the plan and the architecture doc disagree on a **technical** decision, the **architecture doc wins**. If the architecture doc and an ADR disagree, the **ADR wins** (most specific) and the architecture entry is updated to match. Specs implement the above; a spec that contradicts an ADR means the ADR must change first.

`DESIGN.md` is the source of truth for product interface style. If a screen implementation or UI README disagrees with `DESIGN.md`, update the implementation or revise `DESIGN.md` explicitly.

## Open business sign-offs (architecture §13)

- **Data residency:** does any pilot/anchor customer contractually require data **in Turkey**? (ADR-006)
- **AI provider:** which endpoint(s) per data class — China API only for public data, EU/self-hosted for private (DeepSeek default); ship the local-helper model in MVP?; NER quality bar. (ADR-005)
- **KVKK transfer basis taxonomy:** exact processing/transfer-basis options and text versions for EU hosting, cloud AI/OCR, email/SMS, and object storage. Açık rıza is supported where required, but standard contracts/safeguards must also be modeled when applicable. (ADR-005/SPEC-001)
- **Marketing claim:** "EU-hosted (Hetzner), KVKK-aligned" replaces "Turkey-hosted." (ADR-006)

## Launch blockers (must clear before a real tenant goes live)

See [`product/launch-blockers.md`](product/launch-blockers.md). Headline gates: **L1 VERBİS** (non-blocking, counsel review done), **L2 aydınlatma metni** (implemented), **L3/L5 processor registry** (implemented — remaining: sign DPAs + KVKK Board notification), **L8 deadline scenarios** (22 rules, 42 tests, 20 scenarios scaffolded — remaining: lawyer approval), PgBouncer/`SET LOCAL` pinning and tenant-isolation tests green in CI, helper handshake/capability tests green, AI eval gate in CI, tested restore implemented, code-signing CI workflow implemented (remaining: EV cert purchase), staging deploy scripts implemented (remaining: VPS provisioning), and removal of mock-data production paths verified. **Production hardening implemented:** consent management API (`consent.list/grant/revoke`), processing basis management API (`processing_basis.list/create/revoke`), NER quality benchmark suite (10 golden cases, 14 tests), production config validator with Mode 2 blocking detection, deadline risk band classification bugfix (calendar-day based).

## Legal-content gates

- [`product/avukat-gorusme-sure-hesaplama.md`](product/avukat-gorusme-sure-hesaplama.md) — SPEC-013 süre/hesaplama rules. **Lawyer draft received; deadline engine v0 implemented with 22 versioned rules (15 original + 7 İYUK administrative justice), 42 tests, 20 lawyer-review scenarios scaffolded in `deadline-scenarios.ts`. Production legal use requires official-source validation and 20-50 lawyer-approved scenarios.**
- [`product/dilekce-sablonlari.md`](product/dilekce-sablonlari.md) — SPEC-014 template catalog. **Turkish-lawyer MVP/risk and activation answers received; first 5 templates are litigation-focused, with ödeme emrine itiraz split into a separate icra quick-form path. Risk classification DB fields are approved for implementation. System templates stay `lawyer_review_pending` until 3-5 anonymized samples per MVP template, validator tests, UYAP/export tests, and versioned review metadata are complete. Spec updated with risk levels, structured `schema` JSONB, status lifecycle, deterministic validator layer, CRUD API surface, and DOCX/PDF/UDF export pipeline. All unblocked items implemented: template CRUD APIs, prompt architecture, export pipeline, RBAC permissions, tests, and risk level + structured schema DB migration (migration 0007: `template_risk_level` + `template_status` pgEnums, `riskLevel`/`schema`/`status`/`reviewingLawyer`/`reviewedAt` columns, domain types, contracts + Zod, CRUD wiring, RLS policy, 5 MVP system templates seeded as `lawyer_review_pending`).**

## Product UI plans

- [`product/avukat-dashboard-ui-plan.md`](product/avukat-dashboard-ui-plan.md) — screen-by-screen avukat dashboard plan; specified by SPEC-018 and governed by root `DESIGN.md`.

## Ops runbooks

- [`engineering/runbooks/backup-restore.md`](engineering/runbooks/backup-restore.md) — backup schedule, restore drill procedure, RTO/RPO targets (SPEC-007 §5/D22)
- [`engineering/runbooks/vps-hardening.md`](engineering/runbooks/vps-hardening.md) — SSH, firewall, fail2ban, container security, verification checklist (SPEC-007 §6)
- [`engineering/runbooks/incident-hearing-day.md`](engineering/runbooks/incident-hearing-day.md) — P0 incident response for VPS outage on a hearing day

## Historical notes

Superseded architecture-review notes have been removed. The current documentation set is the sole source of truth.

## Review notes (root-level)

- [`../rapor.md`](../rapor.md) — Critical review report (2026-06-28) from practicing-lawyer, systems-engineering, and senior-developer perspectives. Historical reference; not a build spec.
