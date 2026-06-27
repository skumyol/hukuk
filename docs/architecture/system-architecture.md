# HukukAI — Target System Architecture (Bottom-to-Top)

> **Scope:** Web-first, Turkey-serving **dava yönetimi** (case management) platform with UYAP integration, document intelligence, AI workspace, and içtihat/mevzuat (kararlar) access.
> **Primary domain:** Dava yönetimi. **Secondary (later):** İcra takibi (designed-for, not built first).
> **Audience:** engineering team. This document makes **decisions**, not menus. Each layer states a committed decision, why, what was rejected, and the consequences.
> **Status:** Architecture baseline v1 (supersedes scattered notes; pairs with ADR-001/002 and new ADRs below).

---

## 0. How to read this

The system is described in **eleven layers, bottom (infrastructure) to top (product surface)**, plus cross-cutting concerns. Read bottom-up once to understand foundations, then use the **Decision Index** as the quick reference.

Each layer block uses:
- **Decision** — what we are doing (committed).
- **Why** — rationale tied to dava-yönetimi + KVKK + team reality.
- **Rejected** — the main alternative(s) and why not.
- **Consequences** — what this forces downstream.

A few decisions need **business sign-off** (data residency, AI provider) — these are marked ⚠ and listed in §13. They are *decided with a default* so engineering is never blocked.

---

## 1. Guiding principles (the invariants every layer obeys)

1. **Tenant isolation is a database-enforced invariant, not an app convention.** A forgotten `WHERE tenant_id = ?` must never leak data.
2. **The cloud API/DB is the system of record.** The native helper and the browser never own canonical case data.
3. **Every UYAP-affecting action is user-initiated, confirmed, and audited.** No background credential use, ever.
4. **AI output is a claim until verified.** Every AI answer carries citations + a verification status; unverifiable claims are rejected or flagged, never shown as fact.
5. **PII leaves the tenant boundary only with consent and after masking.** Cross-border inference is a KVKK event and is treated as one.
6. **Money is exact.** Integer minor units (kuruş), never floating point.
7. **Everything sensitive is reversible to an audit trail and a backup.** Compliance and recovery are built-in, not added later.
8. **Modular monolith until scale proves otherwise.** Bounded contexts as modules; extract services only on evidence.

---

## 2. Decision Index (one-screen reference)

| # | Layer | Decision |
|---|-------|----------|
| D1 | Hosting | AWS, region **eu-central-1 (Frankfurt)** default; single-tenant **TR-resident deployment** option for enterprises ⚠ |
| D2 | Compute | **ECS Fargate** for API + workers; **SQS** for async jobs. Not Lambda for long jobs |
| D3 | Database | **Aurora PostgreSQL** (Serverless v2), single cluster, **multi-tenant via Row-Level Security** |
| D4 | Tenancy | `tenant_id` on every row; RLS bound to `SET app.current_tenant`; **RDS Proxy** pooling |
| D5 | Search/Vector | **Postgres FTS (Turkish) + pgvector** co-located in Aurora; OpenSearch only as scale path |
| D6 | Blob storage | **S3 + SSE-KMS**, per-tenant key prefix, presigned uploads, versioning on |
| D7 | Money | **bigint kuruş**; rates as `numeric`; ledger model for amounts |
| D8 | Identity | **Amazon Cognito** (eu-central-1) OIDC; custom claims `tenant_id`, `roles`; designed for future **e-Devlet/e-İmza** federation |
| D9 | AuthZ | **RBAC** (avukat / kâtip / stajyer / muhasebe / admin) + resource scopes; enforced in API middleware *and* RLS |
| D10 | Secrets/Crypto | **Secrets Manager + KMS**; envelope encryption for sensitive columns; per-tenant data keys |
| D11 | API style | **Contract-first typed RPC** (shared TS contracts) web↔api; **OpenAPI** for helper + external |
| D12 | Service shape | **Modular monolith** (bounded contexts) + separate **worker** process; outbox pattern |
| D13 | Domain core | Dava-centric model (Matter/Party/Hearing/Deadline/Document/...); icra modeled but inactive |
| D14 | UYAP | **Native helper** + loopback bridge with **origin+token handshake** (ADR-003); user-confirmed job queue; UETS as separate ingestion source |
| D15 | Documents | Ingest pipeline: **UDF/PDF/DOCX → text → legal chunking → embeddings**; OCR via worker |
| D16 | AI | **RAG + single orchestrator** (MVP); PII masking gateway; **citation + claim verification**; mandatory **eval harness** |
| D17 | AI hosting | External LLM via **Bedrock eu-central-1** (or Azure EU) on masked/public data; **local-helper model** for sensitive drafting ⚠ |
| D18 | Kararlar | **Yargı MCP** (Yargıtay/Danıştay/AYM/emsal) + mevzuat.gov.tr; public data, version/freshness-stamped, cached per tenant |
| D19 | Frontend | **Next.js App Router** (RSC) + design tokens + TanStack Query; SSR behind auth |
| D20 | Observability | **OpenTelemetry → CloudWatch/Grafana**; **Sentry** errors; immutable audit stream |
| D21 | Delivery | **Terraform** IaC; GitHub Actions CI/CD; trunk-based; ephemeral preview envs |
| D22 | Backup/DR | Aurora PITR + cross-region snapshot; S3 versioning; **quarterly tested restore** |

ADRs to author from this baseline: **ADR-003** (helper bridge security), **ADR-004** (multi-tenancy = RLS), **ADR-005** (AI provider & data-flow/KVKK), **ADR-006** (data residency), **ADR-007** (money/ledger model).

---

# PART A — FOUNDATION LAYERS

## Layer 0 — Infrastructure & Hosting

**D1 / D2 — Decision.**
Run on **AWS**, primary region **eu-central-1 (Frankfurt)**. Compute is **ECS Fargate** (one service for the API, one for background workers). Async work goes through **SQS** queues. Three environments: `dev`, `staging`, `prod`, each fully isolated (separate VPC, DB cluster, KMS keys). Networking: private subnets for DB/workers, public ALB only in front of the web/API; no DB on public internet.

**Why.** AWS has **no Turkey region**; Frankfurt is the closest mature region with KVKK-workable safeguards and Bedrock availability. Fargate gives container simplicity without managing nodes; it suits **long-running UYAP/OCR/AI jobs** (minutes) that Lambda's timeout and cold-start model handle poorly. SQS decouples the web request path from slow work.

**Rejected.**
- *Lambda-first* — rejected: UYAP portal-assist and OCR/AI runs exceed comfortable Lambda limits and need warm, stateful workers.
- *EKS/Kubernetes* — rejected for now: operational overhead a small team shouldn't carry at MVP; revisit at scale.
- *AWS Turkey region* — does not exist.

**Consequences.**
- "Turkey-hosted" must be **re-framed honestly as "EU-hosted (Frankfurt) under KVKK safeguards,"** OR an **enterprise tier** offered on a **TR-resident single-tenant deployment** (Turkish IaaS / on-prem) for customers with strict residency clauses. → This is the data-residency sign-off in §13 (**ADR-006**).
- A clean **single-tenant deployment topology** must be kept possible from day one (no Frankfurt-only assumptions hard-coded), because the enterprise/TR-resident option reuses it.

---

## Layer 1 — Data Persistence

**D3 / D4 — Decision.**
One **Aurora PostgreSQL (Serverless v2)** cluster is the system of record. **Multi-tenancy is a single shared database with `tenant_id` on every tenant-owned table and PostgreSQL Row-Level Security (RLS)** enforcing isolation. Each request opens a pooled connection (via **RDS Proxy**) and sets `SET LOCAL app.current_tenant = '<uuid>'`; RLS policies filter every query automatically. Schema changes go through **versioned migrations** (Drizzle or Prisma Migrate — pick one and never hand-edit prod).

**Why.** RLS makes isolation a property of the **database**, so an application bug (a forgotten tenant filter) cannot leak another firm's case data — the single most important guarantee for legal SaaS. Shared-DB + RLS is operationally cheap for an early-stage product while still strong. RDS Proxy solves connection exhaustion under Fargate/serverless.

**Rejected.**
- *App-layer tenant filtering only* — rejected: one missed `WHERE` = a KVKK breach. Unacceptable as the sole guard.
- *Schema-per-tenant* — rejected for MVP: migration fan-out and connection complexity outweigh benefit at low tenant counts; revisit for large tenants.
- *DB-per-tenant* — kept as the **enterprise/TR-resident** option only (maps to D1's single-tenant topology), not the default.

**Consequences.**
- Every table (except global reference data) carries `tenant_id` and an RLS policy. A migration lint rule should **fail any new table without RLS**.
- All DB access flows through a context that sets the tenant; no "admin" path bypasses RLS except a narrow, audited superuser job runner.
- Cross-tenant analytics (internal) run in a separate read path, never in the app connection.

**D7 — Money & ledger.** Monetary amounts are **`bigint` in kuruş**; rates/percentages are `numeric`. Amounts that change over time (icra principal + faiz, masraf, tahsilat) use an **append-only ledger** table (entries, never mutate balances). Even though icra is secondary, the **type decision is made now** so dava-side fee tracking (vekalet ücreti, masraf avansı) is correct from day one. (**ADR-007**.)

**Audit store.** `audit_event` is **append-only**: INSERT-only grants, no UPDATE/DELETE for the app role, optional hash-chain (`prev_hash`) for tamper-evidence. Audit is written in the **same transaction** as the action it records (outbox-flushed to long-term store async).

**Retention / deletion / legal-hold.** Every tenant-owned entity has `created_at`, `updated_at`, `deleted_at` (soft delete) and participates in a **retention policy**: KVKK *imha* (destruction) schedules vs. legal retention obligations. A `legal_hold` flag blocks deletion. Hard-delete is a scheduled, audited job, not an API call.

---

## Layer 2 — Identity, Tenancy & Security

**D8 — Identity.** **Amazon Cognito** user pools (eu-central-1) provide authentication via OIDC. Tokens carry custom claims: `tenant_id`, `user_id`, `roles`. The architecture treats identity as **federatable**: a future **e-Devlet / e-İmza / mobile-imza** login is added as an OIDC identity provider behind the same broker without reworking the app.

**Why.** A managed IdP removes a class of security bugs (password storage, MFA, recovery). Cognito is region-pinned to Frankfurt (keeps identity data in the EU), AWS-native, and cheap at MVP scale. OIDC federation is the standard path to e-Devlet/e-İmza later — critical for the Turkish legal market.

**Rejected.** *Self-rolled auth* — rejected: never build this for a compliance product. *Auth0/Okta* — viable, kept as fallback if Cognito's UX/customization frustrates; more expensive. *Ory (self-hosted)* — kept as the option for the **TR-resident** deployment where identity data must also stay in Turkey.

**D9 — Authorization (RBAC).** Roles: **admin, avukat, kâtip, stajyer, muhasebe** (extensible). Permissions are resource+action scopes (e.g., `matter:read`, `uyap_job:confirm`, `finance:read`, `document:export`). Enforcement is **two-layered**: API middleware checks permissions *and* RLS scopes data to the tenant. Sensitive transitions (confirm a UYAP job, export a file, delete) require specific permissions and write an audit event.

**Why.** A büro is multi-role even when small. Granular scopes are needed because **kâtip/stajyer must operate without seeing finances or confirming filings**. Two-layer enforcement means neither a UI bug nor an API bug alone can over-grant.

**D10 — Secrets & cryptography.** AWS **Secrets Manager + KMS**. Data at rest: Aurora and S3 encrypted with **per-environment KMS keys**. The most sensitive columns (e.g., stored UYAP session artifacts, client identifiers) use **envelope encryption with per-tenant data keys**, so a single key compromise doesn't expose all tenants. TLS everywhere in transit. No secret in env-plaintext or in the repo.

**Consequences.** Helper-issued tokens, LLM API keys, UYAP artifacts all live in Secrets Manager. Key rotation is a runbook. Per-tenant data keys mean export/delete flows must also rotate/destroy the tenant key (crypto-shredding supports KVKK *imha*).

---

# PART B — APPLICATION & SERVICES

## Layer 3 — Service Shape, API & Async Work

**D11 / D12 — Decision.**
The backend is a **modular monolith**: a single deployable API composed of **bounded-context modules** (`identity`, `matters`, `documents`, `uyap`, `ai`, `kararlar`, `finance`, `audit`), plus a **separate worker process** that consumes SQS for slow/async work. Communication web↔api is **contract-first typed RPC** over shared TypeScript contracts (single source of truth in `packages/contracts`); the **native helper and any external consumer** use a generated **OpenAPI** surface. Cross-module side effects use the **transactional outbox pattern** → events to SQS → worker.

**Why.** A small team ships and reasons about a modular monolith far faster than microservices, while module boundaries keep the path to extraction open. Typed RPC between two TS codebases (web + api) removes a whole class of integration bugs. The worker split is mandatory because **OCR, UYAP jobs, AI runs, and document processing are slow and must not block HTTP**. Outbox guarantees an action and its event commit atomically (no lost UYAP job, no orphaned AI run).

**Rejected.**
- *Microservices from day one* — rejected: premature distribution tax for a pre-PMF team.
- *Do async work inline in the request* — rejected: UYAP/OCR/AI latencies (seconds–minutes) make this impossible.
- *GraphQL* — rejected for MVP: typed RPC is simpler given a TS-on-both-ends monorepo; revisit if third-party API demand grows.

**Consequences.**
- Module boundaries are enforced (lint/import rules); no module reaches into another's tables — only through its service interface or events.
- Two runtime artifacts from one codebase: `api` (HTTP) and `worker` (SQS consumer). Same domain modules, different entrypoints.
- Every long operation is a **job** with a row (status, attempts, last_error, result artifact) — uniform retry/replay/observability across UYAP, OCR, and AI.

**Job model (shared).** `job(id, tenant_id, kind, status[draft|queued|awaiting_user|running|succeeded|failed], attempts, payload, result_ref, error, requires_user_confirmation, created_by, audit...)`. UYAP jobs, document-processing jobs, and AI runs are all specializations. This single abstraction is the operational backbone.

---

# PART C — DOMAIN & INTEGRATIONS

## Layer 4 — Domain Model (Dava-Centric)

**D13 — Decision.** The core is the **Matter (dava/iş)** aggregate. Icra entities exist in the model but are **inactive** until the icra phase.

**Primary (built now — dava yönetimi):**
- **Client (müvekkil)** — person/organization, KVKK data subject; consent records attach here.
- **Matter (dava/dosya)** — `kind: litigation | advisory | mediation | (enforcement)`; status lifecycle; owning avukat; assigned team.
- **Party (taraf)** — davacı/davalı/vekil/üçüncü kişi, role-typed, linked to Matter.
- **CourtFile (mahkeme dosyası)** — esas no, mahkeme, daire, yargı türü; the UYAP-side identity of a Matter.
- **Hearing (duruşma)** + **InterimDecision (ara karar)** — calendar + outcomes.
- **Deadline (süre)** — `source: manual | uyap | uets | ai_suggested`, `confirmation: confirmed | needs_review`; HMK/CMK/İYUK basis where computed.
- **Document** + **DocumentVersion** + **CitationSpan** — files and the spans AI/citations point at.
- **Task / Assignment** — internal workflow, owner, due.
- **Note** — `type: legal_source | operational` (operational notes steer AI tone but are never cited — carried over from earlier design; keep it).
- **TimeEntry / FeeItem / Expense** — vekalet ücreti, masraf avansı (dava-side finance; uses kuruş + ledger).
- **AuditEvent**, **ConsentRecord**, **RetentionPolicy**.

**Secondary (modeled, dormant — icra):** `EnforcementFile`, `Debtor/Creditor`, `Collection`, interest/faiz ledger entries. Present in the schema design so dava→icra is additive, not a migration.

**Why.** Everything a Turkish litigator does hangs off a Matter and its CourtFile; modeling CourtFile separately from Matter is what makes **UYAP sync** (which keys on esas no / dosya) clean. Deadlines carrying their **source and confirmation** state is what lets AI/UYAP *suggest* without ever silently creating an unconfirmed legal deadline.

**Consequences.** UYAP and UETS write **into Deadline/Hearing/Document as `needs_review` suggestions**; a human confirms. AI writes into Document/CitationSpan/AiRun. No integration mutates a "confirmed" legal fact without a human step.

---

## Layer 5 — UYAP Integration & Native Helper (the hardest layer)

**D14 — Decision.** UYAP access is performed by a **native helper** running on the user's machine, acting **under the user's own UYAP session** (e-İmza / e-Devlet / mobil imza). The web app **never holds UYAP credentials**. The web app and helper communicate over a **loopback (localhost) bridge** secured by an **origin + short-lived token handshake** (the web app, authenticated to our API, fetches a one-time token; the helper validates origin + token before accepting any command). Every UYAP-affecting action is a **job in `awaiting_user` → user confirms → `running`**, and produces an **artifact** (downloaded file, query result, submission receipt) uploaded back to the API. **UETS (e-Tebligat)** is a **separate ingestion source** that creates `needs_review` deadlines/documents. (**ADR-003**.)

**Why.** This is the only posture that is **legally defensible and technically real**: UYAP offers no general third-party API for private software, credential storage is unacceptable risk, and acting in the user's session with explicit confirmation matches both the law and how incumbents operate. The bridge handshake is essential because **a local HTTP endpoint is an attack surface** — without origin+token validation, any website could drive the helper.

**Rejected.**
- *Server-side headless UYAP automation with stored credentials* — rejected: legal + security non-starter.
- *Browser extension only* — kept as a possible helper form factor, but a native helper is needed for e-İmza/file/OS access.
- *Assume official API "later"* — not relied upon; treated as upside, not plan.

**Consequences.**
- UYAP work is **inherently fragile** (UI changes, captcha, session timeouts) → the job queue's **retry/replay + failure audit** is load-bearing, and UYAP adapters are an **ongoing maintenance line item**, not a one-off.
- The helper has its own **release/update channel** and **capability negotiation** with the web app (versions must interoperate).
- Hearings, safahat, tebligat flow in as **suggestions**, preserving principle #3.

---

## Layer 6 — Document Intelligence Pipeline

**D15 — Decision.** Ingestion is a **worker pipeline**: `upload (presigned S3) → type detect → extract (UDF parser / PDF text / DOCX) → OCR fallback (scanned) → normalize → legal chunking (madde/bölüm aware) → embed (pgvector) → index (FTS)`. Each stage is idempotent and recorded on the document-processing job. **UDF (UYAP format) parsing is a first-class module** (recovered/rebuilt from the prior `parser_legacy`), because native `.udf` support is a real differentiator. OCR runs in the worker (PaddleOCR/Tesseract server-side now that we're cloud); a cloud OCR option is opt-in + consent-gated.

**Why.** Retrieval quality is the foundation of the AI value prop, and it is set **here**, by extraction fidelity + Turkish-aware chunking, more than by the LLM. Co-locating embeddings in pgvector (Layer 1) keeps document vectors **inside the tenant's RLS boundary** and transactional with the document row.

**Rejected.** *Vectors in a separate vector DB (Pinecone/Weaviate)* — rejected for MVP: splits the tenant boundary, adds a second consistency problem; pgvector is sufficient until scale. *Client-side extraction* — rejected: server worker is simpler and consistent now that data is cloud-hosted.

**Consequences.** Turkish morphology handling (lemmatization/stopwords/legal synonyms, e.g., Zemberek) lives in this layer and is the highest-leverage retrieval investment. Reprocessing (new embedding model) is a re-run of the pipeline, versioned via `embedding_model_version`.

---

## Layer 7 — AI Workspace (RAG + Verification)

**D16 / D17 — Decision.** AI is **RAG over the tenant's own documents + kararlar**, run by a **single orchestrator** in the MVP (multi-agent deferred). The flow: `retrieve (hybrid FTS+vector, RRF) → PII masking gateway → LLM (external or local) → programmatic citations → citation + claim verification → answer contract`. **PII masking is a mandatory gateway** before any external/cross-border LLM call. External inference uses **AWS Bedrock in eu-central-1** (e.g., Claude / Mistral) on **masked or public** data; **sensitive drafting (unmasked party data)** is routed to a **local-helper model** or blocked. A **golden Turkish-legal eval set + retrieval/citation metrics** is part of the AI module from the start. (**ADR-005**.)

**Why.** RAG-with-verification is the defensible product: **sourced, checkable answers** rather than a chat toy. The masking gateway + EU-region inference is the KVKK-workable middle path between "useless local-only model" and "leak client data to a US API." Without an eval harness, "verified answers" is an unprovable marketing claim and quality silently regresses.

**Rejected.** *Local-only LLM as default* — rejected (prior review): too weak for Turkish legal reasoning on commodity hardware, and now that we're cloud-first the constraint is gone. *US-hosted LLM on raw client data* — rejected: cross-border KVKK violation by default. *Multi-agent at MVP* — deferred: orchestration complexity without proven single-agent quality.

**Consequences.** Every `AiRun` records **provider, model, region, masked?, citations, verification status, confidence**. The answer contract rejects below a confidence threshold. The PII gateway's quality (NER for names/addresses, not just regex) becomes a **compliance-critical component**, not optional.

---

## Layer 8 — Kararlar (İçtihat & Mevzuat)

**D18 — Decision.** Case-law and legislation access uses **Yargı MCP** (Yargıtay, Danıştay, AYM, emsal/Bedesten) and **mevzuat.gov.tr**. This is **public, non-PII data**, so it may be sent to external LLMs **freely** (no masking needed). Retrieved kararlar/mevzuat are **version- and freshness-stamped**, cached per tenant, and a user can **pin** a precedent into the tenant's local index for reuse. Stale-law guards warn when a cited madde may be superseded.

**Why.** Separating public legal data from private case data is the key insight: it removes the KVKK constraint for the most AI-valuable retrieval, and lets içtihat search be fast and rich. Yargı MCP is a real, maintained interface to exactly these courts.

**Rejected.** *Scraping court sites directly* — rejected: Yargı MCP already normalizes this. *Treating kararlar like private docs (masking them)* — rejected: unnecessary cost, they're public.

**Consequences.** Freshness/version stamping is mandatory because **citing a repealed provision is a correctness failure**. The "pin precedent" feature bridges public kararlar into the tenant's RAG store.

---

# PART D — SURFACE & CROSS-CUTTING

## Layer 9 — Web Frontend

**D19 — Decision.** **Next.js (App Router)** with React Server Components for data-heavy ERP views, behind authenticated SSR. Client state via **TanStack Query** against the typed RPC contracts. A shared **design-token + primitives** package (`packages/ui`). Native-helper interactions happen client-side via the loopback bridge. Turkish-first UI; accessibility and dense-table ergonomics (lawyers live in lists) prioritized.

**Why.** RSC suits read-heavy dosya/list screens; typed contracts keep the UI honest; one design system keeps a small team consistent. The browser is a **view + command surface**, never a data owner.

**Rejected.** *SPA-only (CSR)* — rejected: slower first paint on heavy lists, weaker SSR/SEO for any public surface. *Separate component library per app* — rejected: duplication.

---

## Layer 10 — Cross-Cutting (Observability, Delivery, DR)

**D20 — Observability.** **OpenTelemetry** traces/metrics → CloudWatch (+ Grafana optional); **Sentry** for errors; structured logs with `tenant_id`/`request_id` (never PII in logs). The **audit stream** is separate from operational logs and immutable.

**D21 — Delivery.** **Terraform** for all infra (so the TR-resident/single-tenant topology is reproducible). **GitHub Actions** CI: typecheck, lint (Biome), unit + **tenant-isolation tests** + contract-parity tests, build, deploy. Trunk-based with ephemeral **preview environments**. **`git` from commit zero** (the prior reset lost working code precisely because this was skipped — non-negotiable).

**D22 — Backup/DR.** Aurora automated backups + **PITR**, cross-region snapshot copy; S3 versioning + lifecycle; **Secrets/KMS** documented recovery; **quarterly tested restore** (an untested backup is not a backup). Per-tenant export (KVKK data portability) and crypto-shred delete are first-class operations.

---

## 11. Bottom-to-top dependency map

```
L10 Cross-cutting (obs, CI/CD, IaC, DR) ── wraps everything
        ▲
L9  Web (Next.js, design system)
        ▲ typed RPC
L3  API (modular monolith) ── L4 Domain (Matter-centric)
        ▲                         ▲
        │                    L5 UYAP helper+bridge   L6 Documents pipeline
        │                         ▲                       ▲
L7 AI (RAG+verify) ── uses L6 (vectors) + L8 Kararlar + L0 Bedrock
        ▲
L2  Identity/Tenancy/Security (Cognito, RBAC, KMS)
        ▲
L1  Data (Aurora + RLS + pgvector + S3)
        ▲
L0  Infra (AWS Frankfurt, Fargate, SQS)
```

---

## 12. Build order for the one-avukat MVP (mapped to layers)

The pilot is one avukat — ideally a **litigation-active büro** (dava volume + documents stress the system; icra stays off). Even with one user, **tenancy/auth/audit are built in from commit one** (retrofitting them is a rewrite); package-limits, multi-region, and icra are deferred.

1. **Slice 0 — Foundation (L0–L2):** Terraform infra, Aurora + RLS + one tenant, Cognito auth, RBAC skeleton, audit writer, CI with a **tenant-isolation test that must pass**. `git` + pipeline live.
2. **Slice 1 — Dava core (L3–L4):** Matter/Client/Party/CourtFile/Hearing/Deadline/Task CRUD; dashboard lists; notes; basic fee/expense (kuruş).
3. **Slice 2 — Documents (L6):** upload→extract→**UDF**/PDF/DOCX→OCR→chunk→embed→search. Recover/rebuild the UDF parser.
4. **Slice 3 — Kararlar (L8):** Yargı MCP + mevzuat search, pin precedent, freshness stamps. (No PII → fastest AI win.)
5. **Slice 4 — AI workspace (L7):** RAG over docs+kararlar, PII gateway, citations + verification, **eval set**. Bedrock EU.
6. **Slice 5 — UYAP workbench (L5):** native helper, bridge handshake (ADR-003), user-confirmed jobs, UETS deadline ingestion, retry/replay.
7. **Slice 6 — Polish:** reporting, export (KVKK portability), retention/delete flows, DR restore test.

İcra (L4 dormant entities) activates only after dava is validated.

---

## 13. Decisions needing business sign-off (defaulted, not blocking)

| Decision | Engineering default (proceed on this) | Needs a call on |
|---|---|---|
| **Data residency (ADR-006)** | AWS Frankfurt (EU), KVKK safeguards; offer TR-resident single-tenant for enterprise | Whether any pilot/anchor customer contractually requires data **in Turkey** → if yes, plan TR IaaS deployment early |
| **AI provider/region (ADR-005)** | Bedrock eu-central-1 on masked/public data; local-helper for sensitive | Acceptable cross-border posture + which model(s); budget |
| **"Turkey-hosted" marketing claim** | Re-frame to "EU-hosted, KVKK-compliant" | Sales/positioning wording |
| **Identity** | Cognito now; e-Devlet/e-İmza federation later | When e-İmza login becomes a launch requirement |
| **Local-helper AI model** | Optional, for unmasked sensitive drafting | Whether to ship it in MVP or defer |

---

## 14. What this architecture deliberately defers

İcra takibi execution workflows (active), multi-agent AI orchestration, context/knowledge graph, package-limit billing automation, multi-region active-active, mobile-native apps, and official UYAP API integration — all are **compatible with** this architecture and additive, not blocked by it. They are out of the dava-yönetimi MVP scope on purpose.

---

*This baseline is the source of truth for architecture decisions. Each ⚠/ADR reference (003–007) should be expanded into its own file under `docs/decisions/` as it is finalized.*
