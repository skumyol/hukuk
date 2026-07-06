# HukukAI — Documentation Index

Single entry point for all project documentation. **Start at the top, follow the hierarchy.**

## Current implementation status

The repository is at **architecture/specification + scaffold** maturity. The active code under `hukukai/` builds and typechecks, and Slice 0 now has Docker/Drizzle/RLS/Kratos/RBAC/audit/Graphile scaffolding, refresh-token storage, RLS-safe auth bootstrap functions, idempotent RLS policy SQL, and queue outbox helpers. Fast unit/contract tests are separated from DB-backed RLS/PgBouncer tests; the DB gates run in the infra-backed CI job and require Postgres/PgBouncer locally. Dev and prod Docker Compose files are split (`docker-compose.dev.yml` with Mailpit, `docker-compose.prod.yml` with env-based secrets and `127.0.0.1`-bound ports), orchestrated by `run_dev.sh` (infra + Web + API + worker) and `run_prod.sh` (start/stop/restart/logs/migrate/--check). Slice 3 (Kararlar — İçtihat & Mevzuat) is now implemented: Yargı MCP client adapter, mevzuat provider with freshness guard, pinned_precedent table with RLS, ToolValidator safety layer, 6 API routes with contracts, and 217 passing tests. Slice 4 (AI Workspace) is now substantially implemented: two-stage PII masking (regex + Ollama NER), provider routing with region enforcement, citation/claim verification with Turkish number parsing, eval harness with real pipeline execution and CI gate, SSE streaming, audit events for all AI actions, matter AI chat page, and 310 passing tests.

**The system operates in two modes (ADR-005 §"Phased compliance"):**
- **Mode 1 — Development / non-compliant (current):** stub providers, PII masking gateway implemented (regex + Ollama NER, Mode 1 level), processing-basis gate enforced (Mode 1 level), region routing enforced. The full pipeline works end-to-end with mock data. All compliance interfaces (adapter pattern, hosting classifications, audit structures) are designed and coded. Not yet tied to real `processing_basis_record`/`consent_record` rows or production-hardened NER model.
- **Mode 2 — Production / KVKK-compliant (before real tenant go-live):** real providers with region routing, PII masking gateway, processing/transfer-basis enforcement, consent records, full audit trail. Transition is gated by `product/launch-blockers.md` (L1–L8).

It is **not production-safe** yet: secrets management (SOPS), prod deploy/ops, restore drill, masking preview & avukat consent step (SPEC-004 §6c), NER model quality benchmark, UYAP bridge security, and legal calculators remain open. Mock scaffold data is development-gated behind `ENABLE_MOCK_DATA=true`. Treat the specs below as the build contract and `product/launch-blockers.md` as the go-live gate.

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
| 001 | Data model & RLS (keystone) | draft |
| 002 | API contract — dava core | draft |
| 003 | UYAP helper bridge (+ kurumsal_ws mode) | draft |
| 004 | AI workspace (RAG, masking, rerank, verify, eval) | draft |
| 005 | Document ingestion (UDF, OCR adapter, chunking) | draft |
| 006 | Auth & identity (Ory Kratos) | draft |
| 007 | Deployment & operations (Compose, secrets, backups, CI) | draft |
| 008 | Job queue & worker (Graphile Worker) | draft |
| 009 | Notifications & calendar | draft |
| 010 | Document viewer (PDF.js) & real-time SSE | draft |
| 011 | Tenant onboarding & data import | draft |
| 012 | Agent tools & MCP (Yargı MCP, ToolValidator) | wip |
| 013 | Deadline (süre) engine & legal calculators | draft |
| 014 | Document templates (dilekçe) | draft |
| 015 | Audio transcription (Whisper) | planned |
| 016 | UYAP Kurumsal Web Servisi (enterprise) | planned |
| 017 | AI evaluation harness | draft |
| 018 | Avukat dashboard UI | draft |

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

See [`product/launch-blockers.md`](product/launch-blockers.md). Headline gates: **VERBİS registration** (legal), KVKK processing/transfer-basis model, PgBouncer/`SET LOCAL` pinning and tenant-isolation tests that must remain green in CI, helper handshake/capability tests, AI eval gate, tested restore, and removal of mock-data production paths.

## Legal-content gates

- [`product/avukat-gorusme-sure-hesaplama.md`](product/avukat-gorusme-sure-hesaplama.md) — SPEC-013 süre/hesaplama rules. **Lawyer draft received; implement deadline engine v0 only, with draft fixtures and tests. Production legal use requires official-source validation and 20-50 lawyer-approved scenarios.**
- [`product/dilekce-sablonlari.md`](product/dilekce-sablonlari.md) — SPEC-014 template catalog. **Lawyer draft received; first 5 templates may be scaffolded as drafts, but system templates are not lawyer-approved until samples are reviewed/versioned. Spec updated with risk levels (`low`/`medium`/`high`), structured `schema` JSONB, 3-layer prompt architecture, CRUD API surface, and DOCX/PDF/UDF export pipeline. Unblocked items implemented: template CRUD APIs (7 routes with RLS + audit), 3-layer prompt architecture (`petition-prompts.ts`), DOCX/PDF/UDF export pipeline (`export.ts`), RBAC permissions, 26 tests. Risk classifications and schema fields remain blocked on lawyer sign-off.**

## Product UI plans

- [`product/avukat-dashboard-ui-plan.md`](product/avukat-dashboard-ui-plan.md) — screen-by-screen avukat dashboard plan; specified by SPEC-018 and governed by root `DESIGN.md`.

## Historical notes

Superseded architecture-review notes have been removed. The current documentation set is the sole source of truth.
