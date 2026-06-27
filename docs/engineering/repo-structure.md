# Repo Structure

## Documentation Tree (source of truth)

```text
plan.md                                  Product thesis, scope, MVP slices
docs/
  00-index.md                            Doc map — start here
  architecture/
    system-architecture.md               Canonical technical architecture (D1–D22)
  decisions/
    ADR-001-web-first-native-helper.md
    ADR-002-uyap-portal-assist.md
    ADR-003-helper-web-bridge-security.md
    ADR-004-multitenancy-rls.md
    ADR-005-ai-provider-dataflow-kvkk.md
    ADR-006-data-residency.md
    ADR-007-money-and-ledger.md
  specs/                                 Buildable specs (schemas, contracts, protocols)
    README.md                            Spec index + spec-driven flow
    000-spec-template.md
    001-data-model.md                    Schema + RLS (keystone)
    002-api-contract-dava-core.md
    003-uyap-helper-bridge.md
    004-ai-workspace-contracts.md
    005-document-ingestion-pipeline.md
  product/
    competitive-brief.md
  engineering/
    repo-structure.md                    (this file)
  _legacy/                               Superseded notes (NOT source of truth)
```

## Code Tree (active scaffold)

```text
hukukai/
  apps/
    web/            Primary Next.js web app (RSC) — see system-architecture.md L9
    api/            Modular-monolith API + system of record — L3
    native-helper/  Local companion (UYAP portal-assist, e-imza, OCR) — L5, ADR-003
  packages/
    domain/         Shared domain entity types — L4
    contracts/      Shared API/RPC contracts — L3 (D11)
    ui/             Design tokens and UI primitives — L9
    config/         Shared TypeScript configuration
```

The architecture doc's layer numbers (L0–L10) and decision IDs (D1–D22) are the reference;
each code area above maps to one or more layers.

## Legacy Policy

The old desktop-primary scaffold is retired. Useful pieces should be migrated into the new structure:

- UDF parsing logic → document ingestion pipeline (`system-architecture.md` L6). **Recover the prior `parser_legacy` code first** — it was removed in the reset and is a real differentiator.
- PII masking and citation/claim verification → API/AI service modules (L7, ADR-005).
- Electron process-supervision ideas → `apps/native-helper` (L5, ADR-003).

Do not add new features under old `apps/desktop` or `sidecar` paths.

## Conventions

- Every new tenant-owned DB table ships with `tenant_id` + an RLS policy (ADR-004). A migration check enforces this.
- Money is `bigint` kuruş, never float (ADR-007).
- Each significant technical decision becomes an ADR in `docs/decisions/`, referenced from `system-architecture.md`.
