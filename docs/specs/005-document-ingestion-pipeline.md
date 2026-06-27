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
| 3 | **ocr-fallback** | pages with no/low text | text per page | only for scanned/empty pages; PaddleOCR/Tesseract in worker |
| 4 | **normalize** | raw text | clean text | unicode NFC, dehyphenation, whitespace, Turkish char fixes |
| 5 | **chunk** | normalized text | ordered chunks (madde/bölüm-aware) | §6 |
| 6 | **embed** | chunks | vectors | model + `embedding_model_version`; batched |
| 7 | **index** | chunks | `tsvector` + vector rows | writes `document_chunk`; sets `document.status='ready'` |

On success: `document.status='ready'`, job `succeeded`. On unrecoverable failure: `status='failed'`, job `failed` with `error` (retry/replay via job).

## 5. UDF parser contract (UYAP format — differentiator)

Recover/rebuild from the prior `parser_legacy`. A `.udf` is a ZIP containing `content.xml` (+ `meta.xml`, styles). The parser:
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

## 6. Turkish legal chunking

- Split on legal structure first (**Madde / Bölüm / Fıkra / Bend** markers), then by token budget (target ~512 tokens, overlap ~64), never mid-sentence.
- Preserve `page` per chunk (for citations). Keep `chunk_index` stable/ordered.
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
- A reprocess request (e.g. better OCR) creates a new job and a new `document_version` rather than mutating prior chunks in place.

## 9. Acceptance criteria (testable)

1. A real `.udf` fixture parses to correct text + page mapping; a malformed `.udf` is handled without crashing (flagged).
2. A scanned PDF (no text layer) yields text via OCR fallback; a digital PDF skips OCR.
3. Re-uploading identical bytes does not create a second document or re-embed (dedup).
4. Chunks respect madde/bölüm boundaries and carry correct `page`.
5. Every chunk has a non-null `embedding` with a recorded `embedding_model_version` after stage 7.
6. A failed stage leaves `document.status='failed'` and a replayable job; a successful run sets `status='ready'`.
7. All document rows and chunks are tenant-scoped (RLS) and an `audit_event` records ingestion.
8. Re-embedding swaps vectors atomically per document with no retrieval downtime windows that return mixed-dimension rows.

## 10. Open questions

- OCR engine default (PaddleOCR vs Tesseract) + Turkish accuracy benchmark — decide in Slice 2.
- Turkish lemmatizer choice (Zemberek vs alternatives) and where it runs.
- Token budget / overlap tuning — validate against the eval set (SPEC-004).
- Whether `meta.xml` fields from UDF map to `court_file`/`matter` auto-suggestions (as `needs_review`).
