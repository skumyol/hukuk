# Specs — Spec-Driven Development

This folder holds the **buildable specifications**: the layer between architecture decisions and code. A developer should be able to implement a slice from its spec without re-deriving design choices.

**Current code status:** the `hukukai/` package is a scaffold. Passing build/typecheck does not mean launch readiness; the production gates are the acceptance criteria in these specs plus `../product/launch-blockers.md`. The system operates in **two modes** (ADR-005 §"Phased compliance"): **Mode 1 (current)** — dev/non-compliant with stub providers, no masking, no enforcement gates; **Mode 2** — production/KVKK-compliant with real providers, masking, and enforcement. The specs below describe the Mode 2 target; Mode 1 is the current implementation.

## The chain

```
plan.md  →  architecture/system-architecture.md  →  decisions/ADR-00X  →  specs/SPEC-00X  →  code + tests
(thesis)        (technical truth)                     (one decision)        (buildable detail)   (implementation)
```

- **ADRs** answer *what we decided and why*.
- **Specs** answer *exactly what to build*: schemas, contracts, message formats, states, validation rules, and acceptance criteria.
- Code implements a spec; tests verify the spec's acceptance criteria.

## Rules

1. **A spec is the source of truth for its surface.** If code and spec disagree, the spec is fixed first (or the code is), never left divergent.
2. **Every spec traces upward** to the ADR(s)/decisions it implements, and **downward** to acceptance criteria that are testable.
3. **No silent scope.** Anything a spec defers is listed explicitly under *Out of scope* / *Open questions*.
4. **Specs are present-tense and unversioned** (the repo history is the version history). Update in place.
5. A change that contradicts an ADR requires updating the ADR first.

## Spec index

| Spec | Title | Implements | Status |
|------|-------|-----------|--------|
| [000](000-spec-template.md) | Spec template | — | reference |
| [001](001-data-model.md) | Data model & RLS | ADR-004, ADR-007, Layers 1/4 | draft |
| [002](002-api-contract-dava-core.md) | API contract — dava core (Slice 1) | D11, Layers 3/4 | draft |
| [003](003-uyap-helper-bridge.md) | UYAP helper bridge protocol | ADR-002, ADR-003, Layer 5 | draft |
| [004](004-ai-workspace-contracts.md) | AI workspace contracts (masking, AiRun, answer contract) | ADR-005, Layer 7 | draft |
| [005](005-document-ingestion-pipeline.md) | Document ingestion pipeline | D15, Layer 6 | draft |
| [006](006-auth-identity.md) | Auth & identity (Ory Kratos, JWT, federation) | D8/D23, Layer 2 | draft |
| [007](007-deployment-operations.md) | Deployment & operations (Compose, secrets, backups, CI) | D1/D10/D21/D22/D28 | draft |
| [008](008-job-queue-worker.md) | Job queue & worker (retry, DLQ, stuck jobs) | D2/D12, Layer 3 | draft |
| [009](009-notifications-calendar.md) | Notifications & calendar (email/SMS/in-app, iCal) | D24/D25 | draft |
| [010](010-document-viewer-realtime.md) | Document viewer (PDF.js) & real-time SSE | D26/D27, Layer 9 | draft |
| [011](011-tenant-onboarding-import.md) | Tenant onboarding & data import (CSV, batch UDF, dry-run) | D30 | draft |
| [012](012-agent-tools-mcp.md) | Agent tools & MCP (toolset, ToolValidator, Yargı MCP, routing) | D16/D17/D18, ADR-005 | draft |
| [013](013-deadline-legal-calculators.md) | Deadline (süre) engine & legal calculators (deterministic) | D31, Layer 4 | draft |
| [014](014-document-templates.md) | Dilekçe / document templates (variable fill, risk levels, 3-layer prompt architecture, CRUD APIs, DOCX/PDF/UDF export) | SPEC-012 `draft_document` | draft |
| [015](015-audio-transcription.md) | Audio transcription (Whisper → searchable text) | D32, Layer 6 | planned |
| [016](016-uyap-kurumsal-web-servisi.md) | UYAP Kurumsal Web Servisi (enterprise SOAP/VPN mode) | ADR-002, SPEC-003 §1b | planned |
| [017](017-eval-harness.md) | AI evaluation harness (golden set, metrics, CI gate) | ADR-005, SPEC-004/012 | draft |
| [018](018-avukat-dashboard-ui.md) | Avukat dashboard UI (routes, screen contracts, states) | DESIGN.md, D19/D26/D27/D29 | draft |

**Build dependency order**

- **Before product logic:** 001 (data model/RLS), 006 (auth), 007 (deploy/ops), 008 (job queue). Tenant isolation, auth, audit, secrets, backups, and CI gates come first.
- **Slice 1:** 002 (API/dava core) + 009 (notifications/calendar) + 010 (viewer/realtime) once 001/006 are executable.
- **Avukat UI:** 018 can start as shell/screen scaffolding immediately, but production data states depend on 002/009/010/013/014.
- **Documents:** 005 after storage/jobs are available.
- **UYAP:** 003 only after auth, job, audit, helper pairing, and capability-parity tests exist.
- **AI:** 004 + 017 only after 001/005 exist; masking, processing/transfer-basis gate, provider routing, citation verification, and eval must be executable before any "verified AI" claim.
- **Legal content gates:** 013 and 014 have lawyer-draft input in `../product/`, but remain approval-gated. SPEC-013 should be implemented as a deadline-first v0 with draft fixtures; production legal use requires official-source validation and 20-50 lawyer-approved scenarios. SPEC-014 system templates remain drafts until samples are reviewed and versioned; spec now includes risk levels, 3-layer prompt architecture, CRUD API surface, and export pipeline — CRUD/prompt/export scaffolding is unblocked, risk classifications and schema fields are blocked on lawyer sign-off.

## Status values

`draft` (being written) · `review` (ready for team read) · `accepted` (build against this) · `superseded` (removed; repo history is the archive).
