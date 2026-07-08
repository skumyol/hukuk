# ADR-005: AI Provider, Data Flow & KVKK

**Status:** Accepted; counsel review completed (conditional sign-off — see §"Counsel review" below). Implements `system-architecture.md` D16/D17 / Layer 7–8.
**Related:** ADR-006 (residency), ADR-004 (tenant isolation of vectors), ADR-002 (user-driven boundaries).

## Context

The product's differentiator is **sourced, verified AI** over the lawyer's own documents and over public içtihat/mevzuat. But müvekkil case data is sensitive personal data under KVKK. Sending raw case text to a US-hosted LLM is a cross-border transfer of personal data by default — a compliance violation for most Turkish firms. At the same time, a local-only commodity model is too weak for Turkish legal reasoning. This ADR defines which model runs where, and what data is allowed to cross which boundary.

## Decision

**Split data by sensitivity; mask before any external inference; keep external inference in the EU.**

1. **Two data classes.**
   - **Public legal data** (Yargıtay/Danıştay/AYM kararları, mevzuat) — **not personal data**, may be sent to external LLMs freely.
   - **Tenant private data** (müvekkil docs, notes, party info) — personal data; **must pass the PII-masking gateway** before any external inference, and may only be sent to an **approved EU-region** endpoint.

2. **PII-masking gateway (mandatory).** Before any external LLM call on private data, text passes a masking stage that replaces personal identifiers with stable, unique placeholders. Coverage must include structured PII (TCKN w/ checksum, vergi no, IBAN, phone, email, plaka, passport) **and named entities (person/organization/address) via NER** — not regex alone. Responses are de-masked locally. **If masking confidence is low or NER is unavailable, the external call is blocked** and the request is routed to local-helper inference or refused.

3. **External inference behind a provider adapter**, used for **chat/agent, OCR, and voice transcription**. The adapter makes swapping endpoints (or adding a future EU/TR self-hosted model) a config change. On cloud migration, AWS Bedrock / Azure OpenAI (EU) become drop-in providers. **Provider choice is per data class, not global:**
   - *Public data (kararlar/mevzuat)* → any cost-effective endpoint.
   - *Private case data (masked)* → an endpoint with an **acceptable data posture, preferably EU-hosted.** **Caution:** some cheap first-party APIs (e.g., DeepSeek) are **hosted outside the EU (China)** — sending unmasked personal data there is a cross-border transfer to a non-adequate country and is not acceptable by default. Either mask first *and* keep it to an acceptable region, or use the local-helper path.

   **Implemented providers** (centralized registry at `apps/api/src/modules/providers/`, env-based selection):

   | Adapter | Implemented providers | MVP default | Hosting |
   |---------|----------------------|-------------|---------|
   | **OCR** | `MistralOcrProvider` (Mistral Document AI, `@mistralai/mistralai`), `TesseractOcrProvider` (local), `StubOcrProvider` | **Mistral OCR** (`mistral-ocr-latest`) | **EU** |
   | **LLM** | `OpenRouterLlmProvider` (OpenAI-compatible via OpenRouter, `openai` SDK), `StubLlmProvider` | **OpenRouter / DeepSeek** (`deepseek/deepseek-v4-flash`) | non_eu |
   | **Voice** | `OpenRouterVoiceProvider` (Voxtral via OpenRouter), `StubVoiceProvider` | **OpenRouter / Voxtral** (`mistralai/voxtral-small-24b-2507`) | non_eu |

   - **Mistral OCR** is chosen as the MVP OCR provider because it is **EU-hosted**, satisfying the KVKK requirement for private case documents (which cannot be masked before OCR). DeepSeek-OCR remains a candidate for self-hosting or public-data OCR pending eval benchmarks.
   - **OpenRouter** is used as the LLM and voice gateway because it provides an OpenAI-compatible API to multiple model families (DeepSeek, Voxtral, etc.) behind a single SDK. The OpenRouter endpoint is `non_eu` — suitable for public data and dev/testing, but **rejected for private data** by the routing rules unless explicitly allow-listed.
   - **Self-hosted Whisper** (`hosting='local'`) remains the intended production path for private audio transcription; the OpenRouter/Voxtral provider is for dev/testing only in that context.
   - The original DeepSeek-first-party decision still applies as a design principle; the implementation uses OpenRouter as the transport to access DeepSeek models (and others) without being locked to a single vendor's API.

4. **Local-helper inference for unmasked sensitive work.** Drafting that genuinely needs unmasked party data (e.g., a petition with real names) runs on a **local model via the native helper**, or is blocked. This path keeps data on the user's machine. *(Shipping the local-helper model in MVP vs. deferring is the one business sign-off — see Open.)*

5. **Lawful basis is explicit and recorded.** Cloud AI on private data requires a recorded processing/transfer basis tied to the provider, region, purpose, policy version, and processor/subprocessor record. Açık rıza is supported and recorded when it is the chosen/required basis, but it is not hard-coded as the only possible basis; standard contracts/safeguards or other legally approved bases must also be representable. Every `AiRun` records **provider, model, region, masked (bool), data_class, processing_basis_ref, consent_ref when applicable, prompt token count** — so any inference is auditable after the fact.

6. **Retrieval is tenant-scoped.** RAG retrieves only from the tenant's own document vectors (pgvector under RLS, ADR-004) plus public kararlar. No cross-tenant retrieval, ever.

7. **Answer contract + verification (non-negotiable).** Every answer carries programmatic citations (`document_uuid` + page/span; the system formats the citation text, the model never fabricates citation strings) and a **verification pass** (citation validity + claim/number/date checks). Below a confidence threshold the system **rejects** rather than guesses, and unverifiable claims are stripped or flagged.

8. **Eval harness from day one.** A **golden Turkish-legal QA set** with ground-truth citations measures retrieval recall, citation correctness, hallucination rate, and refusal calibration. AI features do not ship without passing baseline metrics; the set grows from real (anonymized) pilot queries.

## Rationale

The public/private split is the key unlock: it removes the KVKK constraint from the most AI-valuable retrieval (içtihat), while the masking gateway + EU-region inference makes private-data AI workable rather than reckless. Masking with **NER, not just regex**, is required because names and addresses are exactly the personal data KVKK cares about and regex can't find them. The verification layer and eval harness are what let us *truthfully* market "verified answers."

## Alternatives considered

- **Local-only default LLM** — rejected: insufficient Turkish legal quality on commodity hardware; the cloud-first pivot removed the reason for it.
- **US-hosted frontier model on raw data** — rejected: cross-border KVKK violation by default.
- **No masking, rely on contractual DPA only** — rejected: a DPA doesn't make raw müvekkil PII transfer acceptable to clients; masking is defense in depth and a sales asset.
- **Multi-agent orchestration at MVP** — deferred: prove single-orchestrator quality (measured by the eval set) first.

## Consequences

- The **masking gateway becomes a compliance-critical component** with its own tests and quality bar (NER model selection, Turkish coverage).
- `AiRun`/`AiCitation`/`AiVerification` tables are first-class and audited.
- A KVKK *aydınlatma* + processing/transfer-basis flow gates cloud-AI-on-private-data; if the required basis is missing, expired, or revoked, the product degrades to local-helper or public-only AI.
- Provider/model/region choice is centralized behind an adapter so swapping hosted endpoints, or adding an EU/TR self-hosted model later, is a config change.

## Phased compliance — two modes (deliberate)

The system is designed to operate in **two modes**. This is intentional: functionality is built and validated first, KVKK compliance is layered on before real müvekkil data touches the system.

### Mode 1 — Development / non-compliant (current)

| Aspect | State |
|--------|-------|
| **Providers** | Stub providers for OCR, LLM, and voice (`StubOcrProvider`, `StubLlmProvider`, `StubVoiceProvider`). Real providers (Mistral, OpenRouter) are implemented and tested but not the default. NER provider (Ollama local + stub) implemented. |
| **PII masking gateway** | **Implemented (Mode 1 level).** Two-stage masking: regex (TCKN, IBAN, phone, email, VKN, plate, passport) + async NER via Ollama local model. Confidence scoring with NER availability check. Threshold gate (0.85) routes to local-only when NER unavailable and names detected. Not yet production-hardened (NER model quality benchmark pending). |
| **Processing/transfer-basis gate** | **Enforced (Mode 1 level).** Basis check with consent flow implemented. Region routing enforced — `non_eu` providers rejected for private data. Not yet tied to real `processing_basis_record` / `consent_record` rows (no real tenant data). |
| **Region routing** | **Enforced.** Router rejects `non_eu` providers for private data (even masked) unless explicitly allow-listed. |
| **Audit trail** | Document ingestion, job processing, and AI runs are audited (`ai.ask`, `ai.run.list`, `ai.run.get`). |
| **Data** | Development-gated mock data (`ENABLE_MOCK_DATA=true`). No real müvekkil data. |

**Purpose:** get the full pipeline working end-to-end — upload, extract, OCR, chunk, embed, index, retrieve, view — without the compliance layer blocking development. All provider interfaces, routing rules, and audit structures are designed and coded, but the enforcement gates are not yet active.

### Mode 2 — Production / KVKK-compliant (before real tenant go-live)

| Aspect | State |
|--------|-------|
| **Providers** | Real providers with env-based selection. Mistral OCR (EU) for private docs, OpenRouter/DeepSeek for public data, self-hosted Whisper for private audio. |
| **PII masking gateway** | **Implemented and enforced.** NER + structured PII masking with confidence threshold. Blocks external calls below threshold. |
| **Processing/transfer-basis gate** | **Enforced.** Every external private-data call checks `processing_basis_record` validity, consent status, and policy version. |
| **Region routing** | **Enforced.** Router rejects `non_eu` providers for private data (even masked) unless explicitly allow-listed. |
| **Audit trail** | Every `AiRun` records provider, model, region, masked, data_class, processing_basis, consent. |
| **Data** | Real müvekkil data. VERBİS registered, aydınlatma metni displayed, DPAs signed. |

**Transition gate:** the switch from Mode 1 to Mode 2 is gated by `docs/product/launch-blockers.md` (items L1–L8). No real tenant goes live until all legal/KVKK blockers are cleared.

> **This is not "compliance as an afterthought":** the adapter interfaces, hosting classifications, audit structures, and routing rules are all designed and coded in Mode 1. Mode 2 activates enforcement — it does not add new architecture. The compliance shape is baked in; the enforcement gates are what's deferred.

## Counsel review (completed 2026-07-07)

Full review at `docs/legal/kvkk-counsel-review.md`. Key outcomes:

1. **Taxonomy revised.** `legal_basis`, `transfer_basis`, and `consent_scope` enums updated per counsel's KVKK m.5/m.9 analysis. Old values migrated in DB migration 0010.
2. **`public_data` → `made_public_by_data_subject`.** Counsel clarified that court decisions and public legal content are not automatically KVKK-exempt; only data made public by the data subject themselves qualifies under m.5/1-d. Added `not_personal_data` as a separate basis for genuinely anonymized content.
3. **Transfer basis: standard contracts, not explicit consent, is the primary m.9 mechanism.** Counsel advised that systematic SaaS cross-border transfers (S1/S2/S6) should use `standard_contract_*` variants, not `explicit_consent`. Explicit consent is for exceptional/ad-hoc transfers only.
4. **Masking = pseudonymization, not anonymization.** Counsel confirmed that masked data with reversible placeholders is still personal data under KVKK. Masking is a technical/administrative safeguard, not a basis for `not_personal_data`.
5. **Special category data.** Added `special_category_explicit_consent` and `special_category_legal_basis` to handle KVKK m.6 (health, criminal conviction, biometric, etc.) which may appear in legal case files.
6. **Aydınlatma metni + açık rıza texts drafted.** Templates provided in counsel review (§8, §9). Must be customizable per law firm.
7. **VERBİS: conditional.** Depends on HukukAI's corporate residency, employee count, and balance sheet — see `docs/product/launch-blockers.md` L1.
8. **Role model: HukukAI is veri işleyen (processor) for müvekkil data, veri sorumlusu (controller) for its own user/billing/security data.** Private tenant data must not be used for model training.

**Conditional sign-off granted:** launch permitted once the 10 conditions in counsel review §12 are met. Marketing language: **"KVKK-aligned, EU-hosted, local-first safeguards, no model training on private client data."**

## Open questions (remaining)

- **Ship local-helper model in MVP or defer?** (Affects sensitive-drafting coverage at launch.)
- Which hosted endpoint(s) per data class (public vs masked-private) and the cost envelope; which are EU-hosted.
- NER model for Turkish masking: hosted vs. local; quality benchmark threshold that gates the external path.
- Whether an EU transfer + masking posture satisfies target anchor customers, or some require local-helper-only for all private inference.
- DPA + subprocessor list + standard contract notification to KVKK Board (5 business days after signing).
- VERBİS final determination based on corporate structure (see launch-blockers L1).
