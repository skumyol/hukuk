# Launch Blockers & Compliance Checklist

Items that **must** be resolved before onboarding a real tenant with real müvekkil data. These are not "open questions" — they gate go-live. Owner + status to be tracked.

> **This checklist is the Mode 1 → Mode 2 transition gate** (ADR-005 §"Phased compliance"). The system currently runs in **Mode 1** (dev/non-compliant: stub providers, no masking, no enforcement). Clearing the items below activates **Mode 2** (production/KVKK-compliant). No real tenant goes live until all items are closed.

## Legal / KVKK (hard gates)

| # | Item | Why it blocks | Owner | Status |
|---|---|---|---|---|
| L1 | **VERBİS registration** (Veri Sorumluları Sicili) | Processing personal data in Turkey generally requires registering as a *veri sorumlusu* (subject to exemption thresholds). Operating without it where required is a KVKK violation. **Confirm applicability with counsel; register if required before go-live.** | legal | ☐ |
| L2 | **Aydınlatma metni** (privacy notice) + in-app display | KVKK m.10 — data subjects must be informed at first contact. | legal | ☐ |
| L3 | **Lawful processing + transfer-basis model** for cloud AI / cloud OCR / EU hosting | Açık rıza must be supported where required, but it is not the only legal basis. The product must record the processing basis, cross-border transfer basis (consent, standard contract/safeguard, undertaking, etc.), policy version, provider, region, and withdrawal/revocation status. | legal+eng | ☐ |
| L4 | **Veri işleyen sözleşmeleri** (DPAs) with processors | Email/SMS/LLM/OCR/object-storage providers are processors; KVKK requires contracts. | legal | ☐ |
| L5 | **Processor/subprocessor registry + cross-border transfer register** | If personal data leaves Turkey or is processed by a third party, the lawful transfer basis and processor chain must be documentable for diligence and data-subject responses. | legal+eng | ☐ |
| L6 | **Veri sahibi başvuru** (data-subject request) flow | Export + deletion (crypto-shred) operational and tested (SPEC-001/006/007). | eng | ☐ |
| L7 | **İmha / retention policy** active | Retention + legal-hold + scheduled destruction working (SPEC-001). | eng | ☐ |
| L8 | **Lawyer-validated legal content** for deadlines/calculators and first templates | Lawyer draft received for SPEC-013/SPEC-014. Deadline v0 implemented with `requires_lawyer_review=true` fixtures — 15 versioned rules seeded, pure compute engine, holiday calendar with iCal sync via Graphile Worker, UI compute panel, 33+ tests. Production use remains blocked until official-source validation and 20-50 lawyer-approved scenarios pass; system templates remain drafts until samples are reviewed/versioned. SPEC-014 unblocked items implemented: template CRUD APIs (7 routes with RLS + audit), 3-layer prompt architecture (`petition-prompts.ts`), DOCX/PDF/UDF export pipeline (`export.ts`), RBAC permissions, 26 tests. Risk classifications and schema fields remain blocked on lawyer sign-off. | legal+product+eng | ◐ |

> **Note:** This product is **EU-hosted (Hetzner), KVKK-aligned** — *not* "data physically in Turkey" (ADR-006). Marketing/contracts must use the correct claim. A TR-resident single-tenant tier is the option for residency-strict customers.

## Technical (must-pass before Slice 1 business logic)

| # | Item | Why it blocks | Status |
|---|---|---|---|
| T1 | **PgBouncer transaction-mode + `SET LOCAL app.current_tenant` pinning** verified by a spike | The #1 infra assumption: if pinning is wrong, tenant context bleeds across requests = cross-tenant data leak (ADR-004). Test exists and runs in the DB-backed CI job; keep it green as pooler config evolves. | ◐ |
| T2 | **Tenant-isolation negative tests** green in CI | The RLS backstop must be proven (ADR-004). Test exists and runs in the DB-backed CI job; verify in CI before treating Slice 0 as complete. | ◐ |
| T3 | **AI eval gate** wired in CI (SPEC-017) | "Verified answers" unprovable otherwise. | ☐ |
| T4 | **Tested backup restore** into a scratch env (SPEC-007 D22) | Single-node MVP; backups are the only safety net. | ☐ |
| T5 | **Secrets**: no plaintext in repo/images; SOPS/age working | Compliance + security. | ☐ |
| T6 | **Helper code-signing** (EV Authenticode + macOS notarization) | Unsigned helper = AV warnings, no trust (SPEC-007 §9). | ☐ |
| T7 | **Helper handshake + capability-negotiation tests** | Loopback helper is a local attack surface; origin/token/sessionKey, DNS-rebinding rejection, replay rejection, and capability drift tests must pass before UYAP/UETS work. | ☐ |
| T8 | **No mock-data production paths** | API/web scaffold data is development-gated behind `ENABLE_MOCK_DATA=true`; helper reports `stub`, not `ready`. Keep this invariant before pilot. | ☑ |

## Operational

| # | Item | Status |
|---|---|---|
| O1 | RTO/RPO documented (recommend RTO < 2h, RPO < 24h for pilot) | ☐ |
| O2 | Staging environment live (mirrors prod) | ☐ |
| O3 | Incident/runbook for VPS down on a hearing day | ☐ |

> Review this list at the end of Slice 0 and again before the pilot tenant goes live.
