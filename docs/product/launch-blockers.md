# Launch Blockers & Compliance Checklist

Items that **must** be resolved before onboarding a real tenant with real müvekkil data. These are not "open questions" — they gate go-live. Owner + status to be tracked.

> **This checklist is the Mode 1 → Mode 2 transition gate** (ADR-005 §"Phased compliance"). The system currently runs in **Mode 1** (dev/non-compliant: stub providers, PII masking gateway implemented at Mode 1 level, processing-basis gate enforced at Mode 1 level, region routing enforced). Clearing the items below activates **Mode 2** (production/KVKK-compliant: real providers, production-hardened NER, full enforcement). No real tenant goes live until all items are closed.

## Legal / KVKK (hard gates)

| # | Item | Why it blocks | Owner | Status |
|---|---|---|---|---|
| L1 | **VERBİS registration** (Veri Sorumluları Sicili) | Processing personal data in Turkey generally requires registering as a *veri sorumlusu* (subject to exemption thresholds). Operating without it where required is a KVKK violation. **Confirm applicability with counsel; register if required before go-live.** | legal | ☐ |
| L2 | **Aydınlatma metni** (privacy notice) + in-app display | KVKK m.10 — data subjects must be informed at first contact. | legal | ☐ |
| L3 | **Lawful processing + transfer-basis model** for cloud AI / cloud OCR / EU hosting | Açık rıza must be supported where required, but it is not the only legal basis. The product must record the processing basis, cross-border transfer basis (consent, standard contract/safeguard, undertaking, etc.), policy version, provider, region, and withdrawal/revocation status. | legal+eng | ☐ |
| L4 | **Veri işleyen sözleşmeleri** (DPAs) with processors | Email/SMS/LLM/OCR/object-storage providers are processors; KVKK requires contracts. | legal | ☐ |
| L5 | **Processor/subprocessor registry + cross-border transfer register** | If personal data leaves Turkey or is processed by a third party, the lawful transfer basis and processor chain must be documentable for diligence and data-subject responses. | legal+eng | ☐ |
| L6 | **Veri sahibi başvuru** (data-subject request) flow | Export + deletion (crypto-shred) operational and tested (SPEC-001/006/007). | eng | ☑ |
| L7 | **İmha / retention policy** active | Retention + legal-hold + scheduled destruction working (SPEC-001). | eng | ☑ |
| L8 | **Lawyer-validated legal content** for deadlines/calculators and first templates | Lawyer draft received for SPEC-013/SPEC-014. Deadline v0 implemented with `requires_lawyer_review=true` fixtures — 15 versioned rules seeded, pure compute engine, holiday calendar with iCal sync via Graphile Worker, UI compute panel, 33+ tests. Production use remains blocked until official-source validation, İYUK administrative-justice fixture coverage, and 20-50 lawyer-approved scenarios pass. SPEC-014 unblocked items implemented: template CRUD APIs (7 routes with RLS + audit), prompt architecture, DOCX/PDF/UDF export pipeline, RBAC permissions, tests. Risk level + structured schema DB migration implemented: `template_risk_level` + `template_status` pgEnums, `riskLevel`/`schema`/`status`/`reviewingLawyer`/`reviewedAt` columns (migration 0007), domain types, contracts + Zod, CRUD wiring, RLS policy, 5 MVP system templates seeded (`lawyer_review_pending`, `isActive:false`). System templates must remain `lawyer_review_pending` until 3-5 anonymized samples per MVP template, validator tests, UYAP/export tests, and versioned activation metadata are complete. | legal+product+eng | ◐ |

> **Note:** This product is **EU-hosted (Hetzner), KVKK-aligned** — *not* "data physically in Turkey" (ADR-006). Marketing/contracts must use the correct claim. A TR-resident single-tenant tier is the option for residency-strict customers.

## Technical (must-pass before Slice 1 business logic)

| # | Item | Why it blocks | Status |
|---|---|---|---|
| T1 | **PgBouncer transaction-mode + `SET LOCAL app.current_tenant` pinning** verified by a spike | The #1 infra assumption: if pinning is wrong, tenant context bleeds across requests = cross-tenant data leak (ADR-004). CI job `rls-isolation` runs 5 PgBouncer spike tests: SET LOCAL works through transaction-mode pooler, RLS blocks reads without context, RLS allows reads with context, no context leak between transactions, concurrent transactions with different tenants show no bleed. PgBouncer CI config fixed: `AUTH_TYPE=any` for passthrough auth, `DB_NAME=hukukai` matching actual database, `GRANT USAGE ON SCHEMA public` added to migration. | ☑ |
| T2 | **Tenant-isolation negative tests** green in CI | The RLS backstop must be proven (ADR-004). CI job `rls-isolation` runs 8 tenant isolation tests: cross-tenant READ blocked, cross-tenant WRITE blocked, no context leak across sequential transactions, audit immutability (INSERT-only, no cross-tenant UPDATE), deadline confirmation invariant (source=uyap → needs_review), no float money columns, RLS coverage on all tenant-owned tables, global tables have no RLS. RLS lint step verifies all 27 tenant-owned tables have enable+force RLS + policy. | ☑ |
| T3 | **AI eval gate** wired in CI (SPEC-017) | "Verified answers" unprovable otherwise. AI eval job runs in CI (`ci.yml` lines 140-162) with stub providers. | ☑ |
| T4 | **Tested backup restore** into a scratch env (SPEC-007 D22) | Single-node MVP; backups are the only safety net. `scripts/backup.sh` (pg_dump + S3 upload + retention) and `scripts/restore-drill.sh` (scratch DB restore + table/row/RLS/extension verification) implemented. Graphile Worker tasks (`backup.ts`) shell out to scripts with system-level audit events (`system.backup`, `system.restore_drill`). `backup.status` admin API endpoint queries last backup/drill results. `run_prod.sh backup` + `restore-drill` manual subcommands. Cron scheduling: daily 02:00 backup, weekly Sun 04:00 restore drill. | ☑ |
| T5 | **Secrets**: no plaintext in repo/images; SOPS/age working | Compliance + security. SOPS config (`.sops.yaml`), secrets template (`secrets.example.yaml`), decrypt-at-deploy script (`scripts/secrets-decrypt.sh`), `.gitignore` hardened. Needs age key generation and first encrypted `secrets.enc.yaml` on prod VPS. | ◐ |
| T6 | **Helper code-signing** (EV Authenticode + macOS notarization) | Unsigned helper = AV warnings, no trust (SPEC-007 §9). | ☐ |
| T7 | **Helper handshake + capability-negotiation tests** | Loopback helper is a local attack surface; origin/token/sessionKey, DNS-rebinding rejection, replay rejection, and capability drift tests must pass before UYAP/UETS work. **Implemented:** Origin allowlist + Host loopback validation at WS upgrade, single-use pairing tokens (60s TTL, IP rate-limited), per-frame sessionKey validation, capability negotiation with per-command capability check, rate limiting (30 cmds/min), job capacity (3 concurrent), token replay rejection. 20 tests across contracts, bridge security, session validation, and API pairing. Native-helper tests added to CI test path. | ☑ |
| T8 | **No mock-data production paths** | API/web scaffold data is development-gated behind `ENABLE_MOCK_DATA=true`; helper reports `stub`, not `ready`. Keep this invariant before pilot. | ☑ |

## Operational

| # | Item | Status |
|---|---|---|
| O1 | RTO/RPO documented (recommend RTO < 2h, RPO < 24h for pilot) | RTO/RPO targets documented in `docs/engineering/runbooks/backup-restore.md`. Backup script + cron template implemented. Graphile Worker cron scheduling (daily 02:00 backup, weekly Sun 04:00 restore drill) with audit events. `backup.status` API endpoint for monitoring. | ☑ |
| O2 | Staging environment live (mirrors prod) | `docker-compose.staging.yml` + `run_staging.sh` implemented. Same images, smaller pool, staging domain defaults. Needs staging VPS provisioning. | ◐ |
| O3 | Incident/runbook for VPS down on a hearing day | Runbook implemented at `docs/engineering/runbooks/incident-hearing-day.md` with triage, comms, recovery (reboot/new VPS/hot-standby), and post-incident procedures. | ◐ |

> Review this list at the end of Slice 0 and again before the pilot tenant goes live.
