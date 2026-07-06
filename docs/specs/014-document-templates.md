# SPEC-014: Document Templates (Dilekçe & Contracts)

**Status:** draft
**Implements:** supports SPEC-012 `draft_document`, `system-architecture.md` Layer 4/7
**Depends on:** SPEC-001 (matter/party/document), SPEC-004 (AI drafting), SPEC-005 (UDF generation), SPEC-012 (tool)

**Legal-content status:** lawyer draft received in `docs/product/dilekce-sablonlari.md`; final system-template approval is still pending sample documents and section validation. Tenant-private templates may be uploaded by a bureau, but HukukAI-provided system templates must not be marked lawyer-approved until reviewed and versioned.

## 1. Purpose

A **template library** for Turkish legal documents (dilekçe, sözleşme, ihtarname, vekaletname, takip talebi…) with **variable fill** from matter/party data and **AI-assisted** drafting, output to DOCX/PDF and **native `.udf`** (SPEC-005 write side). This turns `draft_document` from a raw LLM call into a structured, reviewable, file-ready document — a concrete competitor-parity + AI-edge feature.

## 2. Scope

- **In scope:** template model, variable binding from domain data, deterministic fill, AI-assisted sections, review/edit, export (DOCX/PDF/UDF), versioning, audit.
- **Out of scope:** the LLM drafting internals (SPEC-004), UDF format mechanics (SPEC-005), e-İmza signing/filing (SPEC-003).
- **Implementation order:** do not bundle this with SPEC-013 deadline v0. Build the deadline engine first; templates may scaffold metadata and renderer behavior, then integrate computed fields once the relevant calculator endpoint exists.

## 3. Template model (additions to SPEC-001)

**`document_template`**
- `id` PK · `tenant_id` *(null = system/global template)* · `name` · `category text` *(dilekçe|sozlesme|ihtarname|vekaletname|takip_talebi|...)* · `body` *(template with placeholders)* · `variables jsonb` *(declared bindings + types)* · `schema jsonb` *(structured metadata: sections, recipientType, tone, legalReviewRequired)* · `riskLevel text` *(low|medium|high)* · `jurisdiction text` · `version int` · `is_active bool` · `lawyer_reviewed bool`
- `IX (tenant_id, category)`. RLS on (system templates readable by all tenants, editable only by admin/us).

**`schema` JSONB structure:**
```json
{
  "sections": ["recipient", "applicant_info", "subject", "explanations", "legal_grounds", "evidence", "request", "attachments", "date_signature"],
  "recipientType": "court|institution|municipality|bar_association|other",
  "tone": "formal_neutral_turkish",
  "legalReviewRequired": true
}
```

**`riskLevel` classification:**
- `low` — simple administrative petitions (genel dilekçe, belediye, okul, izin, abonelik iptali). No legal rights at stake; AI drafting via external masked routing is acceptable.
- `medium` — semi-formal documents (ihtarname, sözleşme, vekaletname, iş başvuru). Legal consequences but not court filings; AI drafting with lawyer review.
- `high` — court filings & litigation (dava dilekçesi, istinaf, temyiz, boşanma, ceza, icra). Legal rights at stake; AI drafting via local/sensitive path only; lawyer review mandatory before export.

- **Two layers:** **system templates** (curated, lawyer-reviewed, shared) and **tenant templates** (a büro's own, private). A tenant can clone a system template and customize.

## 4. Variable binding

- Placeholders reference domain data: `{{matter.title}}`, `{{party[davaci].displayName}}`, `{{court_file.esasNo}}`, `{{deadline.dueAt}}`, `{{calc.faiz(...)}}` (SPEC-013).
- Binding is **deterministic** where the source is structured (names, dates, amounts in kuruş formatted to TL); **money/dates use the canonical formatters** (no float, ADR-007).
- Missing required variables block export with a clear "fill these" list (no silent blanks in a legal document).
- Variables must be classified as:
  - `deterministic`: filled only from structured matter/court/deadline/calculator data.
  - `ai_draft`: generated as an editable suggestion.
  - `lawyer_confirm`: must be explicitly reviewed before final export/filing.

Avukat draft classification:

- Deterministic: mahkeme adı, taraf bilgileri, esas no / karar no, tebliğ tarihi, süre son günü, dava değeri, harç/masraf/vekalet hesabı, ekler listesi.
- AI draft: olay özeti, açıklamalar, hukuki değerlendirme taslağı, sonuç-talep alternatifleri.
- Lawyer-confirm: talep miktarı, kesin hukuki sonuç, süre son günü, imza and final beyan.

## 5. AI-assisted sections (3-layer prompt architecture)

A template may mark sections as **AI-draftable** (e.g. "olaylar", "hukuki sebepler"). These run through the SPEC-004 drafting path using a **3-layer prompt architecture**:

### Layer A — Master system prompt (static)
General petition drafting rules shared across all templates:
- Formal Turkish, neutral tone.
- Do not invent laws, case numbers, dates, evidence, addresses, institutions, or personal details.
- Use placeholders (`[AD SOYAD]`, `[TARİH]`) for missing required information.
- For high-risk legal documents, include a lawyer-review note.
- Output must be clean and ready to export to DOCX/PDF.

### Layer B — Template-specific prompt (generated from `schema` + `variables`)
Per-template instructions built from the template's structured metadata:
- Template name, category, institution type, risk level.
- Required fields and their types (from `variables`).
- Ordered section structure (from `schema.sections`).
- Tone and legal-review requirement (from `schema.tone`, `schema.legalReviewRequired`).
- Section-by-section drafting instructions.

### Layer C — User-data extraction prompt (fixed)
Extracts structured JSON from freeform user input:
- Returns JSON only; does not infer missing information.
- Maps extracted fields to template variable names.
- Reports `missing_required_fields` array.

### Routing by risk level
- `low` risk: AI drafting via external masked/EU routing when a valid processing/transfer basis exists.
- `medium` risk: AI drafting with mandatory lawyer review before export.
- `high` risk: AI drafting via **local/sensitive path only** (unmasked party data stays in-house); lawyer review mandatory before export.

### Invariants
- AI fills *suggestions*; the lawyer edits. The model never finalizes a filing.
- Citations to matter documents/kararlar are required where factual/legal claims are used.
- Generated text is stored as `AiRun` with provenance (provider, model, region, masked, data_class).

AI must not compute deterministic fields. If a template needs a deadline, faiz, harç, gider avansı, or AAÜT amount, it must call the SPEC-013 deterministic calculator or require explicit user input until that calculator exists.

## 5.1 Draft MVP System Template Set

The first HukukAI-provided system template wave is limited to:

1. Genel dava dilekçesi
2. Cevap dilekçesi
3. Bilirkişi raporuna itiraz
4. Hukuk istinaf dilekçesi
5. İcra ödeme emrine itiraz / işçilik alacağı dava dilekçesi

These may be seeded only as draft templates with `lawyer_reviewed=false` until final lawyer approval. Boşanma, ceza şikayet, ihtiyati tedbir, and ihtarname are second-wave items.

## 6. Output & export pipeline

- Render to **DOCX** and **PDF**, and to **`.udf`** via the UDF generation path (SPEC-005 §5) so the draft is UYAP-ready.
- Export runs as an async job (`JobKind = "export"`) via the Graphile Worker queue (SPEC-008).
- **DOCX generation:** TypeScript DOCX library (e.g. `docx` npm package or `docxtemplater`) — template body + bound variables → formatted DOCX with Turkish legal formatting.
- **PDF generation:** Headless rendering (LibreOffice headless or Puppeteer print-to-PDF) from DOCX or rendered HTML.
- **UDF generation:** SPEC-005 §5 write-side path — structured XML → UYAP Editör-compatible `.udf`.
- Each generated document is stored as a `document` (`source_kind='generated'`) + `document_version`; edits create new versions.
- The "draft → export `.udf` → file via helper into UYAP" chain (SPEC-003) is the end-to-end differentiator.
- Export is blocked if required variables are missing (§4).

## 7. Validation rules & invariants

1. A legal document never exports with unfilled **required** variables.
2. Money/dates use canonical formatters (kuruş→TL, TR date format); never raw floats.
3. AI-draftable sections route by risk level: `high` → local/sensitive only; `medium` → lawyer review required; `low` → external masked routing acceptable with valid basis.
4. Generated documents are versioned and audited; the lawyer confirms before anything is filed.
5. System templates are lawyer-reviewed and versioned; tenant edits don't mutate the system original.
6. `riskLevel` is required on all templates; system templates cannot be marked `lawyer_reviewed=true` without a risk classification.
7. `schema.sections` must be non-empty and ordered; each section maps to a region in the template `body`.
8. The 3-layer prompt output (Layer A + B + C) is persisted as part of the `AiRun` provenance record for auditability.

## 8. Acceptance criteria (testable)

1. Filling a dilekçe template from a matter binds party names, esas no, and a kuruş amount formatted correctly.
2. Exporting with a missing required field is blocked with the field list.
3. Export produces valid DOCX, PDF, and a `.udf` that opens in the UYAP Editör (round-trip, SPEC-005).
4. An AI-draftable section routes to the local/sensitive provider for `high` risk templates, not an external endpoint.
5. Editing a generated document creates a new `document_version`; the action is audited.
6. A system template cannot be marked `lawyer_reviewed=true` until the corresponding entry in `docs/product/dilekce-sablonlari.md` is answered, reviewed, versioned, and backed by at least one approved sample.
7. A template with `riskLevel=high` blocks export without a lawyer review confirmation.
8. The 3-layer prompt architecture produces structured output: Layer C extracts JSON from user input, Layer B generates template-specific drafting instructions, Layer A enforces global quality rules.
9. `schema.sections` validation rejects templates with empty or unordered sections.
10. Export runs as an async job (`JobKind="export"`) and produces a downloadable file stored as a `document` with `source_kind='generated'`.

## 9. Open questions

- Final section structure and sample text for the first 5 draft system templates.
- Template authoring format (Markdown+placeholders vs a structured editor / TipTap).
- Whether tenant template sharing across a büro needs per-template permissions.
- Export library selection: `docx` npm package (programmatic, full control) vs `docxtemplater` (template-based, easier for non-technical template authoring).
- Prompt storage: store Layer B prompts in DB (per-template column) vs generate dynamically from `schema` + `variables` at runtime.
- PDF generation method: LibreOffice headless (server-side, DOCX→PDF fidelity) vs Puppeteer (HTML→PDF, more styling control but less DOCX fidelity).
- Competitor research: whether to build a standalone crawler for dilekcehane.com public pages for taxonomy mapping, or rely on the existing `dilekce-sablonlari.md` catalog which already has a richer legal-specific taxonomy.

## 10. Template CRUD API surface

The templates module exposes the following RPC methods (Zod contracts in `packages/contracts`):

| Method | Permission | Description |
|---|---|---|
| `template.list` | `templates:read` | List templates (system + tenant), filter by category/riskLevel |
| `template.get` | `templates:read` | Get single template with full body + schema + variables |
| `template.create` | `templates:write` | Create tenant-private template |
| `template.update` | `templates:write` | Update tenant template (creates new version) |
| `template.clone` | `templates:write` | Clone a system template into a tenant-private copy |
| `template.render` | `templates:read` | Bind variables from matter data, return filled body + missing list + AI sections |
| `template.export` | `templates:read` | Enqueue export job (DOCX/PDF/UDF), return job ID |

System templates (`tenant_id=null`) are read-only for tenants; only admin can create/update system templates. Tenant templates are scoped by RLS.
