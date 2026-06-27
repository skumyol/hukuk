# HukukAI — Web-First Turkish Legal Practice ERP + AI Workspace

**Positioning:** EU-hosted (Hetzner), web-first practice ERP for high-volume Turkish law offices, with a native helper for UYAP portal-assist, e-signature handoff, local files, OCR, and optional local AI.

---

## 1. Product Thesis

The primary product is a **multi-tenant web ERP** for Turkish lawyers, with dava yönetimi as the core and icra as a secondary, additive phase. It competes with DavaProWeb/İcraPro-style products on operational depth while exceeding them with verified AI document intelligence.

The product wins by combining:

- **Practice ERP:** matters, parties, assignments, deadlines, hearings, fees, expenses, reports (enforcement files modeled but dormant until the icra phase).
- **UYAP workbench:** user-driven portal assist through a native helper, not unsupported credential storage.
- **AI workspace:** source-linked legal QA, missing-document checks, petition/talep drafting, and claim verification.
- **Compliance posture:** EU-hosted SaaS, per-tenant audit, explicit cloud-AI consent, PII masking before external inference, and local helper for sensitive workflows.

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
- `UyapJob`, `UyapArtifact`
- `AiRun`, `AiCitation`, `AiVerification`
- `AuditEvent`

## 4. MVP Slices

1. **Foundation:** tenant-aware API, auth boundary placeholder, roles, audit event writer, package limits.
2. **ERP workspace:** matter/enforcement file list, party records, assignments, deadlines, hearings.
3. **UYAP workbench:** native helper handshake, user-confirmed job model, artifact upload, failure replay.
4. **Documents:** UDF/PDF/DOCX import, OCR extraction, normalized text, citation spans.
5. **Finance:** expenses, payments, collections, balance reporting.
6. **AI:** verified answers, missing-document checks, petition/talep drafts, local-only sensitive drafting option.
7. **Reports:** enforcement throughput, staff workload, deadline risk, collections, client portfolio.

## 5. Guardrails

- No background UYAP credential harvesting.
- Every UYAP-affecting action is user-confirmed and auditable.
- Cloud AI requires explicit tenant/user consent and records provider/model/location.
- Drafts that include unmasked sensitive party data can be forced through local helper AI.
- AI answers must carry citations and verification status; unsupported claims are rejected or marked.
- Every sensitive action writes an `AuditEvent`.

## 6. Immediate Engineering Priorities

- Keep one active scaffold under `hukukai/`; legacy parser code must be migrated or archived.
- Make typecheck and tests runnable from the repo root.
- Add contract-first API/RPC types before implementation.
- Add tenant isolation tests before implementing business workflows.
- Use docs as source of truth (see `docs/00-index.md` for the full map):
  - **Canonical architecture:** [`docs/architecture/system-architecture.md`](docs/architecture/system-architecture.md) — bottom-to-top decisions D1–D22. This plan is the product thesis; the architecture doc is the technical source of truth.
  - **Decisions:** `docs/decisions/ADR-001` … `ADR-007`.
  - **Product:** `docs/product/competitive-brief.md`. **Repo:** `docs/engineering/repo-structure.md`.

## 7. Source-of-Truth Hierarchy

```
plan.md (this file)                        ← product thesis, scope, slices
  ↓ refines into
docs/architecture/system-architecture.md   ← canonical technical architecture (D1–D22)
  ↓ each decision expands into
docs/decisions/ADR-00X.md                  ← one decision per file
  ↘ supported by
docs/product/competitive-brief.md · docs/engineering/repo-structure.md
```

When this plan and the architecture doc disagree on a technical decision, **the architecture doc wins** and this plan is updated to match.
