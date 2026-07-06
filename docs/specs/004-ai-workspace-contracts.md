# SPEC-004: AI Workspace Contracts

**Status:** draft
**Implements:** ADR-005 (AI provider, data flow & KVKK), `system-architecture.md` D16/D17 / Layers 7–8
**Depends on:** SPEC-001 (`ai_run`, `ai_claim`, `citation_span`, `document_chunk`, `processing_basis_record`, `consent_record`, `processor_registry`), SPEC-005 (chunks/embeddings), SPEC-002 (envelope)

## 1. Purpose

Defines the contracts for the AI workspace: the request/response API, the retrieval step, the **PII masking gateway**, the **LLM provider adapter**, citation + claim verification, the **answer contract** (confidence/refusal), lawful processing/transfer basis checks, `ai_run` provenance, and streaming events. The goal is *sourced, verified, KVKK-safe* answers.

## 2. Scope

- **In scope:** interfaces and data contracts for QA, drafting, and missing-document checks; masking; provider adapter; verification; answer contract; persistence; streaming.
- **Out of scope:** model training/fine-tuning, multi-agent orchestration (deferred), the document pipeline that produces chunks (SPEC-005).

## 3. Flow (single orchestrator, MVP)

```
request → retrieve (hybrid FTS+vector, RRF) → assemble context
       → [data_class decision] → processing/transfer-basis check
       → PII masking gateway (if private+external)
       → LLM provider adapter (hosted API | local-helper)
       → programmatic citations → citation verify + claim verify
       → answer contract (accept | warn | reject) → persist ai_run → respond
```

## 4. Request / response

```ts
type AiAskRequest = {
  matterId?: UUID;            // scopes private retrieval; omit for public-only
  mode: 'qa' | 'draft' | 'missing_doc_check';
  message: string;
  options?: { draftType?: string; maxChunks?: number /*≤8*/ };
};
type Citation = { documentId: UUID; chunkId?: UUID; page?: number; snippet: string; verification: Verification };
type AiAskResponse = {
  runId: UUID;
  status: 'answered' | 'rejected';
  answer?: string;            // present iff answered
  citations: Citation[];
  confidence: number;         // 0..1
  verification: Verification; // overall
  notice?: string;            // e.g. masking/consent note, refusal reason
};
type Verification = 'verified' | 'warning' | 'rejected' | 'unverified';
```

## 5. Retrieval

Pipeline (2025 best-practice): **query transform → retrieve wide (hybrid) → rerank to few → context**.

1. **Query transformation:** rewrite/expand the user query for Turkish morphology (lemma/synonyms) and, for multi-hop questions, decompose into sub-queries. (HyDE optional, eval-gated.)
2. **Hybrid retrieve wide:** FTS (`tsvector`, Turkish) + vector (pgvector) over the **tenant's** `document_chunk` (RLS-scoped) **plus** public kararlar/mevzuat (SPEC-001 §6.12 / Layer 8), fused with **RRF** (k=60). Pull a **wide** candidate set (top ~50 per side).
3. **Rerank:** a **multilingual cross-encoder reranker** (e.g. bge-reranker-v2-m3 / Jina / Cohere Rerank — Turkish-capable, **not** English ms-marco) scores query↔chunk and keeps the top **`maxChunks`** (default 5, ≤8). This is the single biggest retrieval-quality lever (~15–30% on RAGAS-style metrics) and is **on by default**, measured by the eval harness (§11b).
4. `matterId` filters private retrieval to that matter's documents; public sources are always allowed.
5. Returns reranked chunks `{chunkId, documentId, page, text, source: 'tenant'|'public', rerankScore}`.

> The reranker is an **adapter** (like the LLM/OCR), self-hostable for KVKK; private chunks are reranked in-house, never sent to a public reranking API unmasked.

## 6. PII masking gateway (mandatory before external private calls — ADR-005)

```ts
interface MaskingGateway {
  mask(text: string): { masked: string; map: MaskEntry[] };     // names/addresses (NER) + structured (TCKN✓checksum, VKN, IBAN, phone, email, plaka, passport)
  unmask(text: string, map: MaskEntry[]): string;
  confidence(map: MaskEntry[]): number;                          // 0..1 coverage estimate
}
type MaskEntry = { original: string; placeholder: string /* __PII_0001__ */; type: string };
```
Rules:
- Applied to **private** context chunks before any **external** LLM call.
- **Public** data (kararlar/mevzuat) is **not** masked.
- If `confidence` < threshold (config, default 0.85) **or** NER unavailable ⇒ **do not call external**; route to local-helper (`ai.localDrafting`) or refuse with `notice`.
- Placeholders are unique, immutable tokens; the model's output is un-masked locally before display.

## 6b. KVKK processing / transfer-basis gate

Before any external private-data call, the router resolves a valid `processing_basis_record` from SPEC-001:

- `purpose` matches the action (`cloud_ai`, `cloud_ocr`, reranking if external, etc.).
- `processor_id` matches the selected provider/endpoint where applicable.
- `legal_basis` and `transfer_basis` are valid for the data class, region, and provider.
- `policy_version` / aydınlatma text version is recorded.
- If the basis is explicit consent, the linked `consent_record` must be granted and not revoked.
- If the record is expired/revoked/missing, the request routes to local-helper or is refused.

This is broader than "always ask for açık rıza": explicit consent is supported, but standard contracts/safeguards and other lawful bases must be representable and auditable. Final allowed values require legal sign-off.

## 6c. Masking preview & avukat consent (new — not yet implemented)

Before sending private data to an external LLM, the avukat should see what PII was detected and how it will be masked, and explicitly confirm. This is a **defense-in-depth** compliance measure on top of the automatic masking gateway.

```ts
type MaskPreviewRequest = {
  matterId: UUID;
  message: string;
  mode: 'qa' | 'draft' | 'missing_doc_check';
};

type MaskPreviewResponse = {
  dataClass: 'public' | 'private';
  masked: boolean;
  confidence: number;
  maskSummary: { type: string; count: number }[];   // e.g. [{type:'phone', count:2}, {type:'person', count:3}]
  chunkCount: number;
  routingDecision: { provider: string; hosting: string; refused: boolean; reason?: string };
  // No LLM call is made — this is a pre-flight check only
};
```

Flow:
1. Avukat types a question in the matter AI chat.
2. UI calls `ai.mask.preview` — the orchestrator runs retrieve → mask → route, but **stops before the LLM call**.
3. UI displays: "2 TCKN, 1 IBAN, 3 kişi adı maskelenecek. Kalan metin EU-bölgesindeki sağlayıcıya gönderilecek."
4. Avukat confirms (or cancels / edits the question).
5. On confirm, the full `ai.ask` (or `ai.ask.stream`) call proceeds.

**Design notes:**
- The preview reuses the same `retrieve → maskWithNer → confidenceWithNerCheck → routeProvider` pipeline, split from the LLM execution step.
- The preview does **not** persist an `ai_run` (no LLM call, no answer).
- The preview **is** audited as `ai.mask.preview` for compliance traceability.
- For `data_class='public'` (no `matterId`), the preview returns immediately with `masked: false` — no PII to mask.
- If routing refuses (confidence below threshold or no valid basis), the preview shows the refusal reason instead of a masking plan.
- **Implementation plan:** split `aiAsk` into `prepareAsk()` (retrieve + mask + route) and `executeAsk()` (LLM + verify + persist), so the preview reuses `prepareAsk()` without duplicating logic.

## 7. LLM provider adapter

```ts
interface LlmProvider {
  id: string;                 // 'openrouter-llm', 'deepseek', 'eu-openai-compat', 'local-helper', ...
  hosting: 'eu' | 'non_eu' | 'local';
  model: string;              // e.g. 'deepseek/deepseek-v4-flash'
  chat(messages: Msg[], opts?: ChatOpts): Promise<Completion>;
  chatStream(messages: Msg[], opts?: ChatOpts): AsyncIterable<Delta>;
}

type Msg = { role: 'system' | 'user' | 'assistant'; content: string };
type Completion = { text: string; promptTokens?: number; completionTokens?: number; model: string };
type Delta = { text: string; done: boolean };
type ChatOpts = { temperature?: number; maxTokens?: number; stream?: boolean };
```

**Implemented providers** (centralized registry at `apps/api/src/modules/providers/`):

| Provider | `id` | `hosting` | SDK / API | Default model |
|----------|------|-----------|-----------|---------------|
| `OpenRouterLlmProvider` | `openrouter-llm` | `non_eu` | OpenAI-compatible (OpenRouter) | `deepseek/deepseek-v4-flash` |
| `StubLlmProvider` | `stub-llm` | `local` | — (dev/test) | `stub-llm-v1` |

Selection is env-based: `LLM_PROVIDER=stub|openrouter` (default: `stub`), `OPENROUTER_API_KEY`, `LLM_MODEL`. Falls back to stub with a warning if the API key is missing. The OpenRouter provider uses the `openai` SDK with `baseURL=https://openrouter.ai/api/v1`, so any OpenAI-compatible endpoint (AWS Bedrock, Azure OpenAI EU, self-hosted vLLM) is a drop-in via `baseURL` override.

> **Note:** The LLM provider is fully implemented and tested but **not yet consumed** in the pipeline. LLM consumption (RAG, contextual retrieval blurbs, drafting) is gated behind Slice 4 (AI Workspace), per the roadmap: "Do not ship AI features until masking, provider routing, verification, and SPEC-017 eval gates are executable."

Routing (enforced centrally):
- `data_class='public'` → any cost-effective provider.
- `data_class='private'` + masked → provider with `hosting ∈ {eu, local}` and a valid `processing_basis_record` (a `non_eu` provider — e.g. OpenRouter / DeepSeek first-party — is **rejected** for private data, even masked, unless explicitly allow-listed by policy and legal sign-off).
- Unmasked sensitive drafting → `hosting='local'` only, or blocked.
- The model **never emits citation strings**; it returns claims + chunk references; the system formats citations (next section).

## 8. Citations & verification

- **Programmatic citations:** the model references `documentId`+`chunkId`/`page`; the server builds the display citation text from SPEC-001 rows. Reject any citation whose document/page/snippet doesn't validate against the source chunk.
- **Citation verify:** document exists in tenant? page ≤ page_count? snippet fuzzy-matches a chunk on that page (≥0.70)? else `warning`/`rejected`.
- **Claim verify (hallucination guard):** split answer into claims; each claim must be supported by a cited chunk (cosine ≥ threshold) **and** any numbers/dates in the claim must exact-match the cited source (catches "5 yıl" vs "10 yıl"). Unsupported claims are stripped or flagged.
- Persist per-claim results in `ai_claim`, per-citation in `citation_span`.

## 9. Answer contract

- `confidence > 0.75` → answer.
- `0.50 < confidence ≤ 0.75` → answer **with `verification:'warning'`** and a "limited sources, verify" notice.
- `confidence ≤ 0.50` → **reject**: `status:'rejected'`, no fabricated answer, `notice` + suggestions.
- An answer with **zero verified citations** cannot be `answered` (downgrade to rejected).
- `operational` notes (SPEC-001 §6.5) may inform tone/decisions but are **never** returned as citations.

## 10. Persistence & provenance

Every call writes an `ai_run` (SPEC-001 §6.7) with `data_class, provider, model, region/hosting, masked, processing_basis_id, consent_id when applicable, prompt/completion tokens, confidence, status, answer`, plus `ai_claim` and `citation_span` rows, plus an `audit_event`. **Invariant:** `data_class='private'` + external provider ⇒ `masked=true` AND `processing_basis_id` set; if explicit consent is the basis, `consent_id` is also set, else the call is refused.

## 11. Streaming events (optional UI)

```ts
type AiStream =
  | { type:'thinking'; runId:UUID }
  | { type:'retrieved'; count:number }
  | { type:'token'; text:string }
  | { type:'citation'; citation:Citation }
  | { type:'done'; response:AiAskResponse }
  | { type:'error'; code:string; message:string };
```

## 11b. Evaluation harness (mandatory gate — ADR-005)

AI features **do not ship** without passing baseline metrics. The eval harness is part of this spec, not an afterthought.

- **Location:** `docs/specs/eval/` (golden set + metric definitions) and `apps/api`'s test suite (runner). Fixtures (anonymized) under `eval/fixtures/`.
- **Golden set:** a versioned set of `{ question, matterContext?, expected: { mustCiteDocIds?, mustContain?[], mustNotContain?[], acceptableAnswers?[], shouldRefuse?: boolean } }` cases covering QA, drafting, missing-doc checks, and **refusal** cases (insufficient sources). Grows from real anonymized pilot queries.
- **Metrics (per run):**
  - *Retrieval recall@k* — fraction of cases where a required source chunk is in the top-k.
  - *Citation correctness* — fraction of returned citations that validate (doc/page/snippet match).
  - *Hallucination rate* — fraction of answered claims unsupported by cited sources (target → 0).
  - *Refusal calibration* — on `shouldRefuse` cases, fraction correctly rejected; and false-refusal rate on answerable cases.
  - *Number/date accuracy* — exact-match rate for numeric claims.
- **CI gate:** the run produces a JSON report; the build **fails** if any metric drops below its configured threshold (thresholds live in `eval/thresholds.json`). Thresholds start lenient and ratchet up.
- **Provenance:** eval runs record the provider/model/embedding version used, so a model/endpoint swap is re-measured before rollout.

## 12. Acceptance criteria (testable)

1. A private-data request to a `non_eu` provider is rejected by the router (even when masked) unless policy-allow-listed.
2. An external private call with masking `confidence` below threshold falls back to local/refusal, never leaks.
3. The model output containing a fabricated citation (no matching chunk) is dropped; the citation is not shown.
4. A claim with a number absent from cited sources is flagged/stripped.
5. `confidence ≤ 0.5` yields `status:'rejected'` with no `answer`.
6. Every call persists an `ai_run` with full provenance and an `audit_event`.
7. A private external `ai_run` cannot persist with `masked=false` or null `processing_basis_id`; if explicit consent is the basis, it cannot persist with null/revoked `consent_id`.
8. `operational` notes never appear in `citations`.
9. With reranking on, top-`maxChunks` differ from raw RRF order and improve eval recall@k vs RRF-only (measured, §11b); private chunks are reranked in-house (no unmasked external reranking call).
10. (New) `ai.mask.preview` returns a masking plan (PII types, counts, confidence, routing decision) **without** calling the LLM; the avukat can review and confirm before the full `ai.ask` call proceeds.

## 13. Open questions

- NER model for Turkish masking (hosted vs local) + the confidence threshold value — ties to ADR-005 sign-off.
- Embedding model + dimension (must match SPEC-001 `vector(n)`).
- Legal sign-off on allowed processing/transfer-basis values per provider/region and the exact aydınlatma/consent text versions.
- `missing_doc_check`: distinct retrieval strategy or prompt mode? Provisional: a prompt mode that, given a matter's document set + a checklist (per matter type), reports expected-but-absent documents with citations to what *is* present. Finalize when Slice 4 starts.
- Initial metric thresholds for the eval gate (§11b) — set with the first golden set.
