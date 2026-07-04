# SPEC-005: Document Ingestion Pipeline

**Status:** draft
**Implements:** `system-architecture.md` D15 / Layer 6
**Depends on:** SPEC-001 (`document`, `document_version`, `document_chunk`, `job`), SPEC-003 (UYAP artifacts feed in), SPEC-004 (consumes chunks/embeddings)

## 1. Purpose

Defines the worker pipeline that turns an uploaded or UYAP-sourced file into searchable, citable, embedded chunks. Retrieval quality — and therefore the AI value prop — is set here. Each stage is idempotent and recorded on a `document_process` job.

## 2. Scope

- **In scope:** upload/intake, type detection, extraction (UDF/PDF/DOCX), OCR fallback, normalization, Turkish legal chunking, embedding, indexing; job states, idempotency, retries, error handling; the UDF parser contract.
- **Out of scope:** retrieval/RAG (SPEC-004), the storage infra itself (Layer 1 / D6), OCR model internals.

## 3. Intake

- **Upload:** web app requests a **presigned PUT** (`document.requestUpload {matterId, filename, mime, byteSize}` → `{ documentId, uploadUrl, storageKey }`), uploads directly to object storage, then calls `document.commitUpload {documentId, sha256}`. Server creates the `document` row (`status='uploaded'`) and enqueues a `document_process` job.
- **UYAP/UETS:** the helper uploads artifacts the same way; `source_kind='uyap'|'uets'` (SPEC-003 §10).
- **Limits:** max size and allowed MIME set are config; oversize/unknown ⇒ `status='quarantined'` + `VALIDATION`.
- **Dedup:** `(tenant_id, content_sha256)` unique — a re-upload of identical bytes links to the existing document instead of reprocessing.

## 4. Pipeline stages (worker)

Each stage is **idempotent**, writes progress to the `job`, and can resume from the last completed stage.

| # | Stage | Input | Output | Notes |
|---|-------|-------|--------|-------|
| 1 | **detect** | object bytes | mime/type, page_count | magic-bytes + extension; routes to extractor |
| 2 | **extract** | file | raw text + per-page structure | UDF→§5, PDF→text layer, DOCX→XML text |
| 3 | **ocr-fallback** | pages with no/low text | text per page + per-page confidence | only for scanned/empty pages; PaddleOCR/Tesseract in worker; §4b quality gate |
| 4 | **normalize** | raw text | clean text | unicode NFC, dehyphenation, whitespace, Turkish char fixes |
| 5 | **chunk** | normalized text | ordered chunks (madde/bölüm-aware) | §6 |
| 6 | **embed** | chunks | vectors | model + `embedding_model_version`; batched |
| 7 | **index** | chunks | `tsvector` + vector rows | writes `document_chunk`; sets `document.status='ready'` |

On success: `document.status='ready'`, job `succeeded`. On unrecoverable failure: `status='failed'`, job `failed` with `error` (retry/replay via job).

## 4a. OCR as a provider adapter (not hard-wired)

OCR is an **adapter** behind one interface, selected by **data class + region** (same rules as the LLM, ADR-005) and by document difficulty — not a single hard-coded engine.

```ts
interface OcrProvider {
  id: string;                 // 'mistral-ocr' | 'tesseract-tr' | 'stub-ocr' | ...
  hosting: 'eu' | 'non_eu' | 'local';
  extract(image: Bytes, opts?: { lang?: 'tr'; layout?: boolean }): Promise<{
    pages: { page: number; text: string; confidence: number }[];
    markup?: 'markdown' | 'html';
    providerId: string;
  }>;
}
```

**Implemented providers** (centralized registry at `apps/api/src/modules/providers/`):

| Provider | `id` | `hosting` | SDK / API | Default model |
|----------|------|-----------|-----------|---------------|
| `MistralOcrProvider` | `mistral-ocr` | `eu` | `@mistralai/mistralai` (Mistral Document AI) | `mistral-ocr-latest` |
| `TesseractOcrProvider` | `tesseract-tr` | `local` | CLI stub (production: `tesseract` CLI, `tur` lang) | — |
| `StubOcrProvider` | `stub-ocr` | `local` | — (dev/test) | — |

Selection is env-based: `OCR_PROVIDER=stub|mistral|tesseract` (default: `stub`), `MISTRAL_API_KEY`, `OCR_MODEL`. Falls back to Tesseract (with a warning) if `OCR_PROVIDER=mistral` but `MISTRAL_API_KEY` is missing.

**MVP default (implemented):** **Mistral Document AI OCR** (`mistral-ocr-latest`) — EU-hosted, high-quality multilingual OCR with Markdown output and per-page confidence scores. Supports both image (base64) and PDF (document URL) input. This satisfies the KVKK requirement for private case documents: the endpoint is **EU-hosted**, not China.

**Original spec default (deferred):** DeepSeek-OCR via API endpoint (cheap, strong, ~100 languages incl. Turkish, near-lossless tables). DeepSeek-OCR remains a candidate for self-hosting or public-data OCR once the eval harness benchmarks it against Mistral on Turkish legal samples.

**Critical KVKK caveat (OCR is the riskiest external call):** you **cannot mask before OCR** — the input is the raw document image, which for case files is maximum-PII. Therefore:
- **Private case documents** → **Mistral OCR (EU-hosted)** or a **self-hosted** engine (Tesseract-tr, PaddleOCR-VL, DeepSeek-OCR open weights), gated by the SPEC-001 processing/transfer-basis model. Not a China-hosted API by default.
- **Public documents** (mevzuat PDFs, published kararlar) → any cost-effective endpoint.
- The single-avukat pilot may use a hosted endpoint only with a recorded lawful basis; production private OCR should be EU/self-hosted.

**Turkish-OCR candidate set (benchmark on real Turkish legal samples via the eval harness, SPEC-004 §11b):**

| Engine | Type | Why consider | Hosting |
|--------|------|--------------|---------|
| **Mistral OCR** ✅ implemented | VLM (EU-hosted API) | EU-hosted, Markdown output, per-page confidence, multilingual | EU API |
| **DeepSeek-OCR** | VLM (open weights) | cheap, efficient, strong tables/layout, multilingual | API or self-host |
| **Chandra** (Qwen3-VL 9B FT) | VLM | top open-source olmOCR-Bench (Oct 2025) | self-host (GPU) |
| **PaddleOCR-VL** (0.9B) | VLM | tiny/efficient, 109 langs | self-host (modest GPU) |
| **MinerU 2.5** | VLM | best for complex layout/tables/formulas | self-host |
| **Tesseract (tr)** ✅ implemented | classic | fully-local baseline/fallback, best classic for Turkish | local CPU |

**Turkish gotchas (encode in QA):** the **ğ breve** and **ç/ş cedilla** are lost in low-res scans → require/expect **≥300 DPI**; handwritten annotations score lower; Ottoman-script (Arabic) documents are out of scope. Validate with an OCRTurk-style Turkish set. There is **no public Turkish-legal VLM benchmark**, so the choice is decided by our own eval on real samples, not vendor claims.

**Fully-local fallback** (KVKK / no valid external basis / offline): `TesseractOcrProvider` (implemented) or self-hosted PaddleOCR-VL — no document bytes leave the tenant boundary.

## 4b. OCR quality floor & human-in-the-loop (mandatory)

Bad OCR → bad chunks → bad retrieval → bad AI answers. Low-quality extraction must never silently flow downstream.

- **Per-page confidence:** OCR returns a confidence score per page; the document gets an aggregate (e.g. mean of OCR'd pages).
- **Quality gate:** if a page's confidence < `OCR_MIN_CONFIDENCE` (config, default 0.70) or a page yields near-empty/garbage text, that page is flagged `low_quality`.
- **Document outcome:**
  - All pages OK → continue to chunk/embed normally.
  - Some pages `low_quality` → document still becomes `ready`, but flagged `needs_review`; low-quality pages are excluded from embedding **or** included but marked so retrieval can down-weight/annotate them. Affected chunks carry a `low_confidence` flag.
  - Mostly/all low quality → `document.status='needs_review'` (a value added to `doc_status`), **not** indexed for AI until corrected.
- **Correction path:** a reviewer (avukat/katip) can, per document: (a) accept as-is, (b) re-run OCR with a different engine/settings, (c) **manually paste/correct text** for flagged pages (stored as a `document_version` + re-chunk), or (d) mark the document non-AI (searchable by filename/metadata only). **Implemented backend:** `document.applyCorrection` stores corrected text as a new `document_version`, clears old chunks, resets review confidence fields, enqueues `document_process`, and audits the action. The review UI remains a Slice 2 completion task.
- **Surface in UI:** a "documents needing review" queue; AI answers must visibly note when they rely on `low_confidence` chunks.
- **Audit:** OCR confidence, the gate decision, and any manual correction are recorded (`audit_event`).

> Schema deltas for SPEC-001: add `needs_review` to `doc_status`; add `ocr_confidence numeric(4,3)` to `document`; add `low_confidence boolean default false` to `document_chunk`.

## 5. UDF parser contract (UYAP format — differentiator)

**Don't start from zero:** base this on **`saidsurucu/UDF-Toolkit`** (Python: UDF↔DOCX/PDF/MD, scanned-PDF→UDF) and its **`Docs.md` UDF format documentation**, and **`mertcelen/udf-okuyucu`** (client-side JS reader) for the in-browser viewer (SPEC-010). The official **UYAP Editör** is the round-trip reference. *(License note: UDF-Toolkit has no published LICENSE — use the format docs freely; verify/contact the author before reusing code. See `docs/engineering/upstream-references.md`.)*

A `.udf` is a ZIP containing `content.xml` (+ `meta.xml`, styles). The parser:
```ts
interface UdfParser {
  parse(bytes: Uint8Array): {
    text: string;                 // normalized full text
    pages: { page: number; text: string }[];
    meta: Record<string,string>;  // from meta.xml
  };
}
```
- Reads the `<content>` text pool and element offsets; reconstructs paragraph/page order.
- Tolerates: missing `meta.xml`, malformed XML (best-effort + flag), no signature.
- Must be validated against **real `.udf` fixtures** (acceptance §9).

**UDF generation (write side):** the same toolkit converts **DOCX→UDF**, enabling the drafting flow "AI/template drafts a dilekçe → export `.udf` → lawyer files it via the helper into UYAP." This pairs `draft_document` (SPEC-012) + templates (SPEC-014) with native UYAP-format output — a concrete differentiator. Round-trip (parse→edit→regenerate) is validated against the UYAP Editör.

## 6. Turkish legal chunking

- Split on legal structure first (**Madde / Bölüm / Fıkra / Bend** markers), then by token budget (target ~512 tokens, overlap ~64), never mid-sentence.
- Preserve `page` per chunk (for citations). Keep `chunk_index` stable/ordered.
- **Contextual retrieval (on by default):** before embedding, prepend a short, LLM-generated **context blurb** to each chunk (e.g. "Bu paragraf, X davasında zamanaşımı itirazına ilişkin bilirkişi raporundandır") so the embedding/FTS capture what the chunk is *about*, not just its words. This measurably cuts retrieval misses (Anthropic "contextual retrieval"). The blurb is generated once at ingest (cheap model, public-safe only if the doc is public; private docs use the local/sensitive path), stored on the chunk, and indexed alongside the text. Pairs with reranking (SPEC-004 §5).
- Turkish handling: lemmatization/stopwords/legal-synonym aids for the FTS `tsvector` (Zemberek or equivalent) — highest-leverage retrieval investment.
- Empty/garbage pages produce no chunks (not empty chunks).

## 7. Embeddings & indexing

- One embedding model, recorded as `embedding_model_version` on each chunk. Dimension must match SPEC-001 `document_chunk.embedding vector(n)`.
- Re-embedding (model change) = re-run stages 6–7 for affected documents; old vectors replaced atomically per document.
- `tsvector` built with Turkish config; maintained on insert/update.
- ANN index added when chunk volume warrants (SPEC-001 §7); RLS scopes retrieval to tenant before the vector scan.

## 8. Idempotency, retries, errors

- Job carries `attempts`; transient failures (OCR model download, storage blip) retry with backoff; permanent failures (corrupt file) stop at `failed`.
- Re-running a job resumes from the last completed stage (stage checkpoints in `job.payload`/`result_ref`).
- A reprocess request (e.g. better OCR) creates a new job and a new `document_version` rather than mutating prior chunks in place. **Implemented backend:** `document.reprocess` snapshots the current document into `document_version`, clears stale chunks, resets status/confidence fields, enqueues `document_process`, and audits the request.
- UDF `meta.xml` matter/court-file hints are carried through the extraction checkpoint. When present, stage 7 still indexes chunks, sets the document to `needs_review`, and writes `document.udfMetaSuggestion` with the raw metadata and normalized suggestions.

## 9. Acceptance criteria (testable)

1. A real `.udf` fixture parses to correct text + page mapping; a malformed `.udf` is handled without crashing (flagged).
2. A scanned PDF (no text layer) yields text via OCR fallback; a digital PDF skips OCR.
3. Re-uploading identical bytes does not create a second document or re-embed (dedup).
4. Chunks respect madde/bölüm boundaries and carry correct `page`.
5. Every chunk has a non-null `embedding` with a recorded `embedding_model_version` after stage 7.
6. A failed stage leaves `document.status='failed'` and a replayable job; a successful run sets `status='ready'`.
7. All document rows and chunks are tenant-scoped (RLS) and an `audit_event` records ingestion.
8. Re-embedding swaps vectors atomically per document with no retrieval downtime windows that return mixed-dimension rows.
9. A low-confidence scanned page below `OCR_MIN_CONFIDENCE` is flagged; a mostly-low-quality document lands `needs_review` and is **not** AI-indexed until corrected.
10. A manual text correction creates a new `document_version`, re-chunks, and clears the flag; the action is audited.

## 10. Open questions

- OCR is an adapter (§4a); the *winning* engine per data class is decided by the Turkish-legal eval (SPEC-004 §11b), not upfront. MVP default = **Mistral OCR (EU-hosted)**, implemented and wired. DeepSeek-OCR remains a candidate for self-hosting or public-data OCR pending eval benchmarks.
- DeepSeek public API (China) for *public* document OCR — needs the same business sign-off as ADR-005's public-data routing.
- Turkish lemmatizer choice (Zemberek vs alternatives) and where it runs.
- Token budget / overlap tuning — validate against the eval set (SPEC-004).
- **Contextual retrieval blurb (§6):** spec calls for an LLM-generated context blurb prepended to each chunk before embedding. The `LlmProvider` is implemented (SPEC-004 §7) but not yet wired into the chunker — deferred to Slice 4 with the rest of LLM consumption.
