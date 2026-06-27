# packages/domain

Shared business vocabulary and entity types. **Architecture: Layer 4** (`docs/architecture/system-architecture.md`, D13).

## Role

The single definition of the domain entities used across `api`, `web`, and `helper`. Dava-centric: everything hangs off the **Matter** aggregate. Icra entities exist here but are **dormant** until the icra phase (so dava→icra is additive, not a migration).

## What belongs here

- Identity/tenancy: `Tenant`, `User`, `Role`, `Permission`.
- Dava core: `Client`, `Matter`, `Party`, `CourtFile`, `Hearing`, `InterimDecision`, `Deadline`, `Task`, `Note`.
- Documents/AI: `Document`, `DocumentVersion`, `CitationSpan`, `AiRun`, `AiCitation`, `AiVerification`.
- UYAP: `UyapJob`, `UyapArtifact`.
- Finance: `FeeItem`, `Expense`, `TimeEntry`, ledger entries.
- Compliance: `AuditEvent`, `ConsentRecord`, `RetentionPolicy`.
- Icra (dormant): `EnforcementFile`, `Debtor`, `Creditor`, `Collection`.

## Invariants these types must encode

- **`tenant_id` on every tenant-owned entity** (ADR-004).
- **Money as bigint kuruş via a `Money` value object**, rates as decimal — never `number` (ADR-007). *The scaffold's `principalAmountTRY: number` is the bug to fix here.*
- **`Deadline.source`** (`manual | uyap | uets | ai_suggested`) and **`confirmation`** (`confirmed | needs_review`) so integrations suggest, humans confirm.
- **`Note.type`** (`legal_source | operational`) — operational notes steer AI but are never cited.
- Soft-delete + retention fields (`deleted_at`, legal-hold) for KVKK.

## Current state

Scaffold types present (Tenant/User/Matter/EnforcementFile/Deadline/UyapJob/AuditEvent). Money still `number` — replace with `Money`.
