# ADR-005: AI Provider, Data Flow & KVKK

**Status:** Accepted (one business sign-off open). Implements `system-architecture.md` D16/D17 / Layer 7–8.
**Related:** ADR-006 (residency), ADR-004 (tenant isolation of vectors), ADR-002 (user-driven boundaries).

## Context

The product's differentiator is **sourced, verified AI** over the lawyer's own documents and over public içtihat/mevzuat. But müvekkil case data is sensitive personal data under KVKK. Sending raw case text to a US-hosted LLM is a cross-border transfer of personal data by default — a compliance violation for most Turkish firms. At the same time, a local-only commodity model is too weak for Turkish legal reasoning. This ADR defines which model runs where, and what data is allowed to cross which boundary.

## Decision

**Split data by sensitivity; mask before any external inference; keep external inference in the EU.**

1. **Two data classes.**
   - **Public legal data** (Yargıtay/Danıştay/AYM kararları, mevzuat) — **not personal data**, may be sent to external LLMs freely.
   - **Tenant private data** (müvekkil docs, notes, party info) — personal data; **must pass the PII-masking gateway** before any external inference, and may only be sent to an **approved EU-region** endpoint.

2. **PII-masking gateway (mandatory).** Before any external LLM call on private data, text passes a masking stage that replaces personal identifiers with stable, unique placeholders. Coverage must include structured PII (TCKN w/ checksum, vergi no, IBAN, phone, email, plaka, passport) **and named entities (person/organization/address) via NER** — not regex alone. Responses are de-masked locally. **If masking confidence is low or NER is unavailable, the external call is blocked** and the request is routed to local-helper inference or refused.

3. **External inference = the DeepSeek model family (default) behind a provider adapter**, used for **both chat/agent and OCR**. DeepSeek is chosen for cost + capability + open weights (self-hostable). **Crucially, "DeepSeek" ≠ only the China API:** the same models run self-hosted or via EU-hosted providers. **Provider choice is per data class, not global:**
   - *Public data (kararlar/mevzuat)* → any cost-effective endpoint.
   - *Private case data (masked)* → an endpoint with an **acceptable data posture, preferably EU-hosted.** **Caution:** some cheap first-party APIs (e.g., DeepSeek) are **hosted outside the EU (China)** — sending unmasked personal data there is a cross-border transfer to a non-adequate country and is not acceptable by default. Either mask first *and* keep it to an acceptable region, or use the local-helper path.
   - The adapter makes swapping endpoints (or adding a future EU/TR self-hosted model) a config change. On cloud migration, AWS Bedrock / Azure OpenAI (EU) become drop-in providers.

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

## Open questions (sign-off)

- **Ship local-helper model in MVP or defer?** (Affects sensitive-drafting coverage at launch.)
- Which hosted endpoint(s) per data class (public vs masked-private) and the cost envelope; which are EU-hosted.
- NER model for Turkish masking: hosted vs. local; quality benchmark threshold that gates the external path.
- Whether an EU transfer + masking posture satisfies target anchor customers, or some require local-helper-only for all private inference.
- Counsel sign-off on the allowed processing/transfer-basis taxonomy (explicit consent, standard contracts/safeguards, undertakings, etc.) and the exact aydınlatma/consent text versions.
