# SPEC-014: Document Templates (Dilekçe & Contracts)

**Status:** draft
**Implements:** supports SPEC-012 `draft_document`, `system-architecture.md` Layer 4/7
**Depends on:** SPEC-001 (matter/party/document), SPEC-004 (AI drafting), SPEC-005 (UDF generation), SPEC-012 (tool)

**Legal-content status:** template framework only. The initial system-template catalog and required sections are blocked on practicing-avukat input in `docs/product/dilekce-sablonlari.md`; tenant-private templates may be uploaded by a bureau, but HukukAI-provided system templates must not be marked lawyer-approved until reviewed and versioned.

## 1. Purpose

A **template library** for Turkish legal documents (dilekçe, sözleşme, ihtarname, vekaletname, takip talebi…) with **variable fill** from matter/party data and **AI-assisted** drafting, output to DOCX/PDF and **native `.udf`** (SPEC-005 write side). This turns `draft_document` from a raw LLM call into a structured, reviewable, file-ready document — a concrete competitor-parity + AI-edge feature.

## 2. Scope

- **In scope:** template model, variable binding from domain data, deterministic fill, AI-assisted sections, review/edit, export (DOCX/PDF/UDF), versioning, audit.
- **Out of scope:** the LLM drafting internals (SPEC-004), UDF format mechanics (SPEC-005), e-İmza signing/filing (SPEC-003).

## 3. Template model (additions to SPEC-001)

**`document_template`**
- `id` PK · `tenant_id` *(null = system/global template)* · `name` · `category text` *(dilekçe|sozlesme|ihtarname|vekaletname|takip_talebi|...)* · `body` *(template with placeholders)* · `variables jsonb` *(declared bindings + types)* · `jurisdiction text` · `version int` · `is_active bool`
- `IX (tenant_id, category)`. RLS on (system templates readable by all tenants, editable only by admin/us).

- **Two layers:** **system templates** (curated, lawyer-reviewed, shared) and **tenant templates** (a büro's own, private). A tenant can clone a system template and customize.

## 4. Variable binding

- Placeholders reference domain data: `{{matter.title}}`, `{{party[davaci].displayName}}`, `{{court_file.esasNo}}`, `{{deadline.dueAt}}`, `{{calc.faiz(...)}}` (SPEC-013).
- Binding is **deterministic** where the source is structured (names, dates, amounts in kuruş formatted to TL); **money/dates use the canonical formatters** (no float, ADR-007).
- Missing required variables block export with a clear "fill these" list (no silent blanks in a legal document).

## 5. AI-assisted sections

- A template may mark sections as **AI-draftable** (e.g. "olaylar", "hukuki sebepler"). These run through the SPEC-004 drafting path: local/sensitive routing by default for unmasked party data, or external masked/EU routing only when a valid processing/transfer basis exists. Citations to matter documents/kararlar are required where factual/legal claims are used.
- AI fills *suggestions*; the lawyer edits. The model never finalizes a filing.

## 6. Output & export

- Render to **DOCX** and **PDF**, and to **`.udf`** via the UDF generation path (SPEC-005 §5) so the draft is UYAP-ready.
- Each generated document is stored as a `document` (`source_kind='generated'`) + `document_version`; edits create new versions.
- The "draft → export `.udf` → file via helper into UYAP" chain (SPEC-003) is the end-to-end differentiator.

## 7. Validation rules & invariants

1. A legal document never exports with unfilled **required** variables.
2. Money/dates use canonical formatters (kuruş→TL, TR date format); never raw floats.
3. AI-draftable sections use the **local/sensitive** path (unmasked party data stays in-house).
4. Generated documents are versioned and audited; the lawyer confirms before anything is filed.
5. System templates are lawyer-reviewed and versioned; tenant edits don't mutate the system original.

## 8. Acceptance criteria (testable)

1. Filling a dilekçe template from a matter binds party names, esas no, and a kuruş amount formatted correctly.
2. Exporting with a missing required field is blocked with the field list.
3. Export produces valid DOCX, PDF, and a `.udf` that opens in the UYAP Editör (round-trip, SPEC-005).
4. An AI-draftable section routes to the local/sensitive provider, not an external endpoint.
5. Editing a generated document creates a new `document_version`; the action is audited.
6. A system template cannot be marked `lawyer_reviewed=true` until the corresponding entry in `docs/product/dilekce-sablonlari.md` is answered and reviewed.

## 9. Open questions

- Initial system template set (which dilekçe/sözleşme types ship first) — waiting on `docs/product/dilekce-sablonlari.md`.
- Template authoring format (Markdown+placeholders vs a structured editor / TipTap).
- Whether tenant template sharing across a büro needs per-template permissions.
