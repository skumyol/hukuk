# KVKK Processing/Transfer-Basis Taxonomy — Legal Review Request

**To:** [Counsel / KVKK Advisor]
**From:** HukukAI Product Team
**Date:** 2025-07-07
**Re:** Sign-off on lawful processing/transfer-basis taxonomy, aydınlatma metni, and VERBİS applicability
**Related ADRs:** ADR-005 (AI Provider & Data Flow), ADR-006 (Data Residency)
**Launch blockers:** L1 (VERBİS), L2 (Aydınlatma), L3 (Lawful basis model), L4 (DPAs), L5 (Processor registry)

---

## 1. Purpose

We have built the technical enforcement layer for KVKK compliance — a processing/transfer-basis gate that blocks any external AI call on private data unless a valid, unrevoked basis record exists. The database schema, enum values, and runtime enforcement code are implemented and tested.

**What we need from you:**

1. **Review and confirm** that the set of legal bases and transfer bases we support is **legally complete** for our data flows (§3).
2. **Draft or approve** the aydınlatma metni and açık rıza consent text versions (§5).
3. **Confirm** whether VERBİS registration is required, or whether an exemption applies (§6).

---

## 2. System overview — data flows

### 2.1 Data classes

| Class | Description | KVKK status |
|-------|-------------|-------------|
| **Public legal data** | Yargıtay/Danıştay/AYM kararları, mevzuat | Not personal data — no KVKK constraint |
| **Tenant private data** | Müvekkil documents, notes, party info, case files | Personal data under KVKK — full compliance required |

### 2.2 Processing scenarios for private data

| # | Scenario | Where | Leaves Turkey? | Masking? |
|---|----------|-------|----------------|----------|
| S1 | OCR of müvekkil documents | Mistral OCR (EU/France) | Yes → EU | N/A (OCR needs raw text) |
| S2 | LLM inference on private data (chat, Q&A, summarization) | EU-hosted endpoint | Yes → EU | Yes — PII masked before send, de-masked on response |
| S3 | LLM inference on public legal data | Any endpoint (currently OpenRouter/US) | Yes → non-EU | N/A (not personal data) |
| S4 | Voice transcription of private audio | Self-hosted Whisper (local) | No | N/A |
| S5 | Local-helper inference for unmasked drafting | Local model on user's machine | No | N/A |
| S6 | Data storage (DB, documents, vector index) | Hetzner EU VPS (Germany/Finland) | Yes → EU | N/A |

### 2.3 Masking gateway

Before any external LLM call on private data (S2), text passes through a PII-masking gateway:

- **Structured PII:** TCKN (with checksum), vergi no, IBAN, phone, email, plaka, passport → stable unique placeholders.
- **Named entities:** Person/organization/address via NER (Turkish model) → stable unique placeholders.
- **Confidence threshold:** Below 0.85 or NER unavailable → external call **blocked**, routed to local-helper or refused.
- **De-masking:** Responses de-masked locally; provider never sees raw PII.

### 2.4 Hosting posture

- **Default tier:** EU-hosted (Hetzner). Marketing claim: "EU-hosted, KVKK-aligned" — not "data in Turkey."
- **Enterprise tier (future):** TR-resident single-tenant deployment for residency-strict customers.

---

## 3. Current taxonomy — enum values for legal review

### 3.1 `legal_basis` enum (KVKK m.5 — işleme şartları)

| Enum value | KVKK equivalent | Our usage |
|------------|-----------------|-----------|
| `explicit_consent` | Açık rıza (m.5/1-a) | Primary basis for cloud AI on private data. Requires linked, unrevoked consent_record. |
| `contract` | Sözleşmenin ifası (m.5/1-b) | Processing necessary for lawyer-client engagement. |
| `legal_obligation` | Hukuki yükümlülüğün ifası (m.5/1-ç) | Retention, court-ordered processing, regulatory obligations. |
| `legitimate_interest` | Meşru menfaat (m.5/1-f) | TBD — needs counsel opinion on applicability. |
| `establish_exercise_defense_claims` | Hakların tesisi/kullanılması/korunması (m.5/1-e) | Litigation support, evidence preparation, claim defense. |
| `public_data` | Veri açıkça kamuoyuna sunulmuş (m.5/1-d) | Processing of already-public legal documents. |
| `other` | Diğer (m.5/1-c, g) | Catch-all for bases not explicitly enumerated. |

**Questions for counsel:**

- Is this set sufficient? Are there m.5 bases we should add as explicit enum values?
- Should `vital_interests` (m.5/1-c) be separate?
- Should `public_interest` / `public_authority` (m.5/1-ç) be separate from `legal_obligation`?
- Is `legitimate_interest` viable for any of our processing, or should we remove it?

### 3.2 `transfer_basis` enum (KVKK m.9 — yurt dışına veri aktarımı)

| Enum value | KVKK equivalent | Our usage |
|------------|-----------------|-----------|
| `none` | N/A | Local-only processing (S4, S5). No transfer. |
| `explicit_consent` | Açık rıza (m.9/1-a) | Data subject consents to cross-border transfer. |
| `standard_contract` | Standart sözleşme (m.9/1-b) | Standard contractual clauses controller→processor. |
| `undertaking` | Taahhütname (m.9/1-b) | Written undertaking for transfers to non-adequate countries. |
| `bcr` | Bağlayıcı şirket kuralları (m.9/1-b) | Binding corporate rules (likely N/A — no corporate group). |
| `adequacy` | Yeterli koruma sağlayan ülke (m.9/1) | Transfer to adequate-protection country. **Note:** EU may not be on KVKK adequacy list — please confirm. |
| `other_safeguard` | Diğer tedbirler (m.9/2, m.9/3, m.9/4) | Other safeguards/exceptions. |

**Questions for counsel:**

- **S1 (OCR → Mistral EU):** Which transfer basis applies?
- **S2 (LLM → EU, masked):** Does masking change the transfer analysis? If data is effectively anonymized, is this still a "transfer of personal data"?
- **S6 (storage → Hetzner EU):** Which transfer basis applies?
- Is `bcr` relevant, or should we remove it?
- Is `adequacy` useful given EU likely not on the adequacy list?
- Should m.9/2 exceptions (contract performance, public interest) be a separate enum value rather than under `other_safeguard`?

### 3.3 `consent_scope` enum

| Enum value | Covers |
|------------|--------|
| `cloud_ai` | Cloud LLM inference on private data (S2) |
| `cloud_ocr` | Cloud OCR on private documents (S1) |
| `data_processing` | General processing (storage, indexing, retrieval) |
| `marketing` | Marketing communications |

**Questions for counsel:**

- Should we add `cross_border_transfer` as a separate scope?
- Should we add `data_retention` as a separate scope?
- Any other scope needed?

---

## 4. Enforcement mechanism (for context)

The system enforces the taxonomy at runtime:

1. Before any external AI call on private data, the system checks for a valid `processing_basis_record` (unrevoked, not expired, matching tenant + purpose + processor).
2. If legal basis is `explicit_consent`, it additionally checks a linked `consent_record` with `granted=true` and `revokedAt IS NULL`.
3. If no valid basis → call **blocked** or routed to local-helper.
4. Region routing independently rejects `non_eu` providers for private data.
5. Every AI run is audited: provider, model, region, masked, data_class, processing_basis_ref, consent_ref, token count.

If counsel approves a taxonomy, the system enforces it. Missing/revoked basis → graceful degradation, not unlawful processing.

---

## 5. Aydınlatma metni & consent text (Launch blocker L2)

### 5.1 Aydınlatma metni (KVKK m.10)

Displayed in-app at first contact. Must cover:

- Veri sorumlusu identity (HukukAI / the law firm)
- Processing purposes (case management, AI-assisted legal research, document analysis)
- Data categories (identity, contact, case files, documents, voice recordings)
- Recipients / processors (cloud AI providers, OCR providers, hosting — all EU-based)
- Cross-border transfer (to EU, with the basis counsel confirms)
- Retention period
- Data subject rights (KVKK m.11: access, rectification, erasure, portability, objection)

### 5.2 Açık rıza text (per scope)

- **`cloud_ai`:** Consent to send masked müvekkil data to EU-hosted AI for legal analysis.
- **`cloud_ocr`:** Consent to send müvekkil documents to EU-hosted OCR for text extraction.
- **`data_processing`:** Consent to process müvekkil data in EU-hosted cloud for case management.

Each consent text is versioned (system records `text_ref` and `policy_version`).

**Question:** Can you draft these texts, or should we provide a draft for your review?

---

## 6. VERBİS registration (Launch blocker L1)

1. **Are we required to register with VERBİS?**

   Our profile:
   - SaaS provider processing personal data of Turkish data subjects (müvekkil clients of Turkish law firms).
   - EU-hosted; data subjects in Turkey.
   - We are veri sorumlusu; the law firms are also veri sorumluları for their own müvekkil data.

2. **If exemption thresholds apply** (KVKK İstisnalar Tebliği — based on annual number of data subjects and financial thresholds):
   - Are we below the threshold?
   - Can you provide a written opinion documenting the exemption?

3. **If registration is required:**
   - What information/documents do you need from us?
   - Expected timeline?

---

## 7. Summary of deliverables requested

| # | Deliverable | Launch blocker | Priority |
|---|-------------|----------------|----------|
| 1 | Confirm legal_basis enum is complete (or specify additions) | L3 | High |
| 2 | Confirm transfer_basis enum is complete (or specify additions) | L3 | High |
| 3 | Confirm consent_scope enum is complete (or specify additions) | L3 | Medium |
| 4 | Specify which transfer basis applies to S1, S2, S6 | L3, L5 | High |
| 5 | Confirm whether masking changes transfer analysis for S2 | L3 | High |
| 6 | Draft/approve aydınlatma metni | L2 | High |
| 7 | Draft/approve açık rıza texts (per scope) | L2, L3 | High |
| 8 | Confirm VERBİS applicability (register or document exemption) | L1 | High |

---

## Appendix A — Schema reference

### `processing_basis_record` table

```
id                  UUID PK
tenant_id           UUID NOT NULL (FK → tenant)
subject_client_id   UUID (FK → client, nullable)
purpose             TEXT NOT NULL
processor_id        UUID (FK → processor_registry)
legal_basis         legal_basis_enum NOT NULL
transfer_basis      transfer_basis_enum NOT NULL DEFAULT 'none'
data_region         TEXT
policy_version      TEXT NOT NULL
consent_id          UUID (FK → consent_record, nullable)
valid_from          TIMESTAMPTZ NOT NULL DEFAULT now()
valid_until         TIMESTAMPTZ (nullable)
revoked_at          TIMESTAMPTZ (nullable)
notes               TEXT
```

### `consent_record` table

```
id                  UUID PK
tenant_id           UUID NOT NULL (FK → tenant)
subject_client_id   UUID (FK → client, nullable)
scope               consent_scope_enum NOT NULL
granted             BOOLEAN NOT NULL
granted_by_user_id  UUID NOT NULL (FK → app_user)
granted_at          TIMESTAMPTZ NOT NULL DEFAULT now()
revoked_at          TIMESTAMPTZ (nullable)
text_ref            TEXT (versioned consent text reference)
```

### `processor_registry` table

```
id              UUID PK
tenant_id       UUID (FK → tenant, nullable = global default)
name            TEXT NOT NULL
service_kind    TEXT NOT NULL
role            TEXT NOT NULL
country         TEXT
region          TEXT
dpa_ref         TEXT (reference to signed DPA)
transfer_basis  transfer_basis_enum NOT NULL DEFAULT 'none'
is_active       BOOLEAN NOT NULL DEFAULT true
```

### `ai_run` table (audit trail — relevant fields)

```
processing_basis_id   UUID (FK → processing_basis_record)
consent_id            UUID (FK → consent_record)
provider              TEXT
model                 TEXT
region                TEXT
masked                BOOLEAN
data_class            ai_data_class_enum ('public' | 'private')
```
