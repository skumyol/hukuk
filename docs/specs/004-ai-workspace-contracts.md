# SPEC-004: AI Workspace Contracts

**Status:** draft
**Implements:** ADR-005 (AI provider, data flow & KVKK), `system-architecture.md` D16/D17 / Layers 7–8
**Depends on:** SPEC-001 (`ai_run`, `ai_claim`, `citation_span`, `document_chunk`, `consent_record`), SPEC-005 (chunks/embeddings), SPEC-002 (envelope)

## 1. Purpose

Defines the contracts for the AI workspace: the request/response API, the retrieval step, the **PII masking gateway**, the **LLM provider adapter**, citation + claim verification, the **answer contract** (confidence/refusal), `ai_run` provenance, and streaming events. The goal is *sourced, verified, KVKK-safe* answers.

## 2. Scope

- **In scope:** interfaces and data contracts for QA, drafting, and missing-document checks; masking; provider adapter; verification; answer contract; persistence; streaming.
- **Out of scope:** model training/fine-tuning, multi-agent orchestration (deferred), the document pipeline that produces chunks (SPEC-005).

## 3. Flow (single orchestrator, MVP)

```
request → retrieve (hybrid FTS+vector, RRF) → assemble context
       → [data_class decision] → PII masking gateway (if private+external)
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

- **Hybrid:** FTS (`tsvector`, Turkish) + vector (pgvector) over the **tenant's** `document_chunk` (RLS-scoped) **plus** public kararlar/mevzuat (SPEC-001 §6.12 / Layer 8). Fuse with **RRF** (k=60).
- `matterId` filters private retrieval to that matter's documents; public sources are always allowed.
- Cap context to `maxChunks` (default 5, ≤8) by RRF score.
- Returns candidate chunks with `{chunkId, documentId, page, text, source: 'tenant'|'public'}`.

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

## 7. LLM provider adapter

```ts
interface LlmProvider {
  id: string;                 // 'deepseek', 'eu-openai-compat', 'local-helper', ...
  hosting: 'eu' | 'non_eu' | 'local';
  chat(messages: Msg[], opts?: { temperature?; maxTokens?; stream?: boolean }): AsyncIterable<Delta> | Promise<Completion>;
}
```
Routing (enforced centrally):
- `data_class='public'` → any cost-effective provider.
- `data_class='private'` + masked → provider with `hosting ∈ {eu, local}` (a `non_eu` provider — e.g. DeepSeek first-party — is **rejected** for private data, even masked, unless explicitly allow-listed by policy).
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

Every call writes an `ai_run` (SPEC-001 §6.7) with `data_class, provider, model, region/hosting, masked, consent_id, prompt/completion tokens, confidence, status, answer`, plus `ai_claim` and `citation_span` rows, plus an `audit_event`. **Invariant:** `data_class='private'` + external provider ⇒ `masked=true` AND `consent_id` set, else the call is refused.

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

## 12. Acceptance criteria (testable)

1. A private-data request to a `non_eu` provider is rejected by the router (even when masked) unless policy-allow-listed.
2. An external private call with masking `confidence` below threshold falls back to local/refusal, never leaks.
3. The model output containing a fabricated citation (no matching chunk) is dropped; the citation is not shown.
4. A claim with a number absent from cited sources is flagged/stripped.
5. `confidence ≤ 0.5` yields `status:'rejected'` with no `answer`.
6. Every call persists an `ai_run` with full provenance and an `audit_event`.
7. A private external `ai_run` cannot persist with `masked=false` or null `consent_id`.
8. `operational` notes never appear in `citations`.

## 13. Open questions

- NER model for Turkish masking (hosted vs local) + the confidence threshold value — ties to ADR-005 sign-off.
- Embedding model + dimension (must match SPEC-001 `vector(n)`).
- Whether `missing_doc_check` is a distinct retrieval strategy or a prompt mode — define when Slice 4 starts.
- Eval harness location and the golden-set format (recommend `docs/specs/eval/` + a fixtures dir).
