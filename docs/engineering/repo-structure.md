# Repo Structure

## Documentation Tree (source of truth)

```text
plan.md                                  Product thesis, scope, MVP slices
DESIGN.md                               Product interface principles and UI design tokens
docs/
  00-index.md                            Doc map — start here
  architecture/
    system-architecture.md               Canonical technical architecture (D1–D33)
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
    006-auth-identity.md
    007-deployment-operations.md
    008-job-queue-worker.md
    009-notifications-calendar.md
    010-document-viewer-realtime.md
    012-agent-tools-mcp.md
    013-deadline-legal-calculators.md
    011-tenant-onboarding-import.md
    014-document-templates.md
    015-audio-transcription.md
    016-uyap-kurumsal-web-servisi.md
    017-eval-harness.md
    018-avukat-dashboard-ui.md
  product/
    avukat-dashboard-ui-plan.md          Screen-by-screen avukat dashboard UI plan
    feature-parity.md                    Legacy/competitor feature map → spec status
    launch-blockers.md                   KVKK + technical go-live gates (VERBİS, PgBouncer spike…)
    dilekce-sablonlari.md                Dilekçe template catalog (avukat review)
    avukat-gorusme-sure-hesaplama.md     Turkish lawyer intake form for SPEC-013
    competitive-brief.md
  engineering/
    repo-structure.md                    (this file)
    upstream-references.md               Official UYAP integration paths + open-source we reuse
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
  docker/
    postgres/       init.sql — extensions + app role creation
    pgbouncer/      pgbouncer.ini + userlist.txt — transaction-mode pool config
    kratos/         kratos.yml (dev) + kratos.prod.yml (prod) + identity.schema.json
  docker-compose.dev.yml    Dev infra: Postgres+pgvector, PgBouncer, Kratos, Mailpit
  docker-compose.prod.yml   Prod infra: same minus Mailpit, env-based secrets, 127.0.0.1 ports
  .env.example              Dev defaults + documented prod env vars
```

Repo root scripts:

```text
run_dev.sh    Starts Docker dev infra, runs migrations + RLS lint, launches Web + API + worker
run_prod.sh   Manages prod Docker stack: start | stop | restart | logs | migrate | --check
```

The architecture doc's layer numbers (L0–L10) and decision IDs (D1–D33) are the reference;
each code area above maps to one or more layers.

There is exactly one product plan: root `plan.md`. Do not add app-local `plan.md` files under `hukukai/`; package READMEs can point back to the root plan and relevant specs.

There is exactly one product design-principles file: root `DESIGN.md`. UI components and screens should reference it before introducing new colors, typography, spacing, status treatment, or layout patterns.

## Spec-to-Code Skeleton

The code scaffold mirrors the spec tree so work is not only tracked verbally:

```text
hukukai/packages/contracts/src/spec-map.ts       SPEC-001..018 registry; doc path + owner paths
hukukai/packages/contracts/src/index.test.ts     fails if spec docs or owner paths drift

hukukai/apps/web/app/screen-map.ts               SPEC-018 route/screen ownership skeleton

hukukai/apps/api/src/db/                         SPEC-001 RLS/schema/migration home
hukukai/apps/api/src/workers/                    SPEC-008 worker registry
hukukai/apps/api/src/modules/
  identity/                                      SPEC-006
  matters/                                       SPEC-002
  documents/                                     SPEC-005
  uyap/                                          SPEC-003, SPEC-016
  ai/                                            SPEC-004, SPEC-012, SPEC-017
  kararlar/                                      SPEC-012 public legal tools
  finance/                                       SPEC-001, SPEC-013
  audit/                                         SPEC-001, SPEC-007
  jobs/                                          SPEC-008
  notifications/                                 SPEC-009
  viewer/                                        SPEC-010
  onboarding/                                    SPEC-011
  templates/                                     SPEC-014
  deadlines/                                     SPEC-013
  transcription/                                 SPEC-015
  operations/                                    SPEC-007

hukukai/apps/native-helper/src/
  bridge/                                        SPEC-003 pairing/security skeleton
  capabilities/                                  SPEC-003 capability vocabulary
```

These files are descriptors and placeholders, not finished implementations. A module can move from `scaffold` to production only when the acceptance criteria in its spec are implemented and tested.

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
