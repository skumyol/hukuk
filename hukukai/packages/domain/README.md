# packages/domain

Shared business vocabulary and entity types. **Architecture: Layer 4** (`docs/architecture/system-architecture.md`, D13).

## Role

The single definition of the domain entities used across `api`, `web`, and `helper`. Dava-centric: everything hangs off the **Matter** aggregate. Icra entities exist here but are **dormant** until the icra phase (so dava→icra is additive, not a migration).

## What belongs here

- Identity/tenancy: `Tenant`, `User`, `Role`, `Permission`.
- Dava core: `Client`, `Matter`, `Party`, `CourtFile`, `Hearing`, `InterimDecision`, `Deadline`, `Task`, `Note`.
- Documents/AI: `Document`, `DocumentVersion`, `CitationSpan`, `AiRun`, `AiCitation`, `AiVerification`.
- Jobs/UYAP: `Job` (unified async backbone), `UyapArtifact`.
- Finance: `FeeItem`, `Expense`, `TimeEntry`, ledger entries.
- Compliance: `AuditEvent`, `ConsentRecord`, `RetentionPolicy`.
- Icra (dormant): `EnforcementFile`, `Debtor`, `Creditor`, `Collection`.

The authoritative schema is `docs/specs/001-data-model.md`; these TS types mirror it.

## Invariants these types must encode

- **`tenant_id` on every tenant-owned entity** (ADR-004).
- **Money as integer kuruş via a `Money` value object** (`amountKurus`), rates as decimal — never a float TL amount (ADR-007). Aligned with SPEC-001/SPEC-002.
- **`Deadline.source`** (`manual | uyap | uets | ai_suggested`) and **`confirmation`** (`confirmed | needs_review`) so integrations suggest, humans confirm.
- **`Note.type`** (`legal_source | operational`) — operational notes steer AI but are never cited.
- Soft-delete + retention fields (`deleted_at`, legal-hold) for KVKK.

## Current state

Scaffold types aligned to SPEC-001: `Tenant` (`dataRegion: eu|tr`), `User` (`roles`), `Matter`, `Deadline` (source incl. `uets`), `Job` (`JobKind`), `EnforcementFile` (`principalKurus`), `Money`, `AuditEvent`. Full schema lives in SPEC-001.
