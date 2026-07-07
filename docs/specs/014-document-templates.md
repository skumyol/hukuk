# SPEC-014: Document Templates (Dilekçe & Contracts)

**Status:** draft
**Implements:** supports SPEC-012 `draft_document`, `system-architecture.md` Layer 4/7
**Depends on:** SPEC-001 (matter/party/document), SPEC-004 (AI drafting), SPEC-005 (UDF generation), SPEC-012 (tool)

**Legal-content status:** Turkish-lawyer MVP/risk and activation answers received in `docs/product/dilekce-sablonlari.md`. Risk classification, MVP split, heading presets, required/warning fields, AI boundaries, validator gates, private-template treatment, UYAP format expectations, and review metadata requirements are approved for implementation. HukukAI-provided system templates stay `lawyer_review_pending` until sample outputs are reviewed; they become `lawyer_reviewed` after legal content/field/risk approval, and `active` only after 3-5 anonymized sample outputs per MVP template, validator tests, UYAP/export format tests, and versioned reviewer metadata are complete.

## 1. Purpose

A **template library** for Turkish legal documents (dilekçe, sözleşme, ihtarname, vekaletname, takip talebi…) with **variable fill** from matter/party data and **AI-assisted** drafting, output to DOCX/PDF and **native `.udf`** (SPEC-005 write side). This turns `draft_document` from a raw LLM call into a structured, reviewable, file-ready document — a concrete competitor-parity + AI-edge feature.

## 2. Scope

- **In scope:** template model, variable binding from domain data, deterministic fill, AI-assisted sections, review/edit, export (DOCX/PDF/UDF), versioning, audit.
- **Out of scope:** the LLM drafting internals (SPEC-004), UDF format mechanics (SPEC-005), e-İmza signing/filing (SPEC-003).
- **Implementation order:** do not bundle this with SPEC-013 deadline v0. Build the deadline engine first; templates may scaffold metadata and renderer behavior, then integrate computed fields once the relevant calculator endpoint exists.

## 3. Template model (additions to SPEC-001)

**`document_template`**
- `id` PK · `tenant_id` *(null = system/global template)* · `name` · `category text` *(dilekçe|sozlesme|ihtarname|vekaletname|takip_talebi|...)* · `body` *(template with placeholders)* · `variables jsonb` *(declared bindings + types)* · `schema jsonb` *(structured metadata: sections, recipientType, tone, legalReviewRequired, exportGates)* · `riskLevel text` *(low|medium|high)* · `status text` *(draft_internal|lawyer_review_pending|lawyer_reviewed|active|deprecated|archived)* · `reviewing_lawyer text` · `reviewed_at timestamptz` · `jurisdiction text` · `version int` · `is_active bool` · `lawyer_reviewed bool`
- `IX (tenant_id, category)`. RLS on (system templates readable by all tenants, editable only by admin/us).

**`schema` JSONB structure:**
```json
{
  "sections": ["recipient", "applicant_info", "subject", "explanations", "legal_grounds", "evidence", "request", "attachments", "date_signature"],
  "recipientType": "court|institution|municipality|bar_association|other",
  "tone": "formal_neutral_turkish",
  "legalReviewRequired": true,
  "exportGates": ["required_fields", "deterministic_fields_verified", "lawyer_review_confirmed"]
}
```

**`riskLevel` classification:**
- `low` — simple administrative petitions (genel dilekçe, belediye, okul, izin, abonelik iptali). No legal rights at stake; AI drafting via external masked routing is acceptable.
- `medium` — semi-formal documents (ihtarname, sözleşme, vekaletname, iş başvuru). Legal consequences but not court filings; AI drafting with lawyer review.
- `high` — court filings & litigation (dava dilekçesi, istinaf, temyiz, boşanma, ceza, icra). Legal rights at stake; AI drafting via local/sensitive path only; lawyer review mandatory before export.

MVP system templates default to `high` risk. `Ödeme emrine itiraz` and `işçilik alacakları dava dilekçesi` must not be combined into one template because they have different fora, deadlines, attachments, and validation gates. This risk posture is approved for implementation.

**`status` lifecycle:**
- `draft_internal` — internal template work; not visible as a system default.
- `lawyer_review_pending` — ready for legal/sample review.
- `lawyer_reviewed` — reviewed but not yet activated as a system default.
- `active` — visible as a HukukAI system template.
- `deprecated` — visible only for existing/generated historical references.
- `archived` — hidden from normal use.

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

The first HukukAI-provided litigation-focused system template wave is limited to:

1. Genel dava dilekçesi
2. Cevap dilekçesi
3. Bilirkişi raporuna itiraz
4. Hukuk istinaf dilekçesi
5. İşçilik alacakları dava dilekçesi

`İcra ödeme emrine itiraz` is a separate high-risk guided/quick-form template. If the pilot is icra-heavy, it may replace işçilik alacağı as item 5; otherwise it belongs in MVP 1.1. These may be seeded only as draft templates with `lawyer_reviewed=false` and `status='draft_internal'` or `status='lawyer_review_pending'` until final lawyer approval. Boşanma, ceza şikayet, ihtiyati tedbir, and ihtarname are second-wave items.

## 5.2 Template-specific Required Structures

The MVP templates must define required sections and variables at the `schema`/`variables` layer, not only in prompts.

| Template | Required structure highlights | Required gates |
|---|---|---|
| Genel dava dilekçesi | Mahkeme, davacı, davalı, vekil, konu, dava değeri, açıklamalar, deliller, hukuki sebepler, sonuç-talep, ekler, tarih/imza | Party identity, claim value, court, required attachments, lawyer confirmation. |
| Cevap dilekçesi | Mahkeme, esas no, taraf/vekil bilgileri, konu, ilk/usuli itirazlar, cevaplar, deliller, hukuki sebepler, sonuç-talep, ekler, tarih/imza | Prominent structured prompts for jurisdiction, competence, limitation, arbitration, mediation, standing, capacity, procedural objections. |
| Bilirkişi raporuna itiraz | Mahkeme, esas no, taraflar, rapor tarihi, tebliğ tarihi, süre son günü, itirazlar, eksik/hatalı/çelişkili noktalar, ek rapor/yeni bilirkişi/açıklama talebi | Deadline must come from SPEC-013; objection/request types must be structured fields. |
| Hukuk istinaf dilekçesi | BAM dairesine sunulmak üzere ilk derece mahkemesi, esas/karar no, karar tarihi, tebliğ tarihi, süre son günü, istinaf eden, karşı taraf, istinaf sebepleri, sonuç-talep | Judgment/decision data entered, notification date verified, SPEC-013 deadline, appealability/finality confirmation, fee/expense review. |
| İşçilik alacakları dava dilekçesi | İş mahkemesi, taraflar, arabuluculuk bilgisi, çalışma ilişkisi, alacak kalemleri, hesap özeti, deliller, hukuki sebepler, sonuç-talep | Mediation final report required; employment dates/wage/claim types structured; calculations not AI-generated. |

### 5.3 Lawyer-approved MVP gate matrix

The Turkish-lawyer activation answer approves the following implementation matrix. These are schema/validator inputs, not prompt-only instructions.

| Template | Export blockers | Warning-only gaps | AI-draftable sections | Never-AI fields |
|---|---|---|---|---|
| Genel dava dilekçesi | Court, parties, subject, request, signature, claim value for monetary cases, fact-evidence mapping | Extra notes, case-law references, alternative request wording, chronology detail | Facts narrative, explanations, general legal framing, linguistic request draft | Court, parties, file no, claim value, service/deadline data, evidence names/content, signature, authority/representation |
| Cevap dilekçesi | Court, file no, defendant data, response-deadline check, request, signature, lawyer-reviewed procedural-objection checklist | Case-law references, alternative defence wording, detailed chronology | Defence narrative, restructuring facts, responses to claimant allegations, language simplification | File no, deadline computation, parties, whether a procedural objection exists, evidence list, signature, final strategy decision |
| Bilirkişi raporuna itiraz | File no, report service date, deadline check, concrete report section objected to, request, signature | Alternative calculation table, technical explanation, case-law/doctrine reference | Explaining contradictions, calculation-error narrative, missing-review narrative, supplementary/new-expert request reasoning | Report date, service date, deadline computation, technical calculation result, file no, facts absent from report, signature |
| Hukuk istinaf dilekçesi | Judgment file/reasoned decision, service date, deadline check, file no, appeal grounds, request, lawyer approval | Extra case-law, extra legal argument, detailed response to other party | Drafting appeal grounds, explaining contradictions, language for procedural/substantive objections | Service date, deadline computation, decision date/no, final appealability decision, fees/expenses, file no, signature |
| İşçilik alacakları dava dilekçesi | Mediation final report, claim items, claim amount or calculation basis, employment dates, wage, employer data, request, signature | Witness list when not mandatory, payroll notes, case-law references, alternative calculation notes | Employment relationship narrative, termination narrative, claim-item explanations, mediation summary | Wage, claim amount, employment dates, mediation dates, final report content, interest start date, SGK/payroll data, signature |

### 5.4 Structured checklist sets

**Cevap dilekçesi procedural objections** must be explicit checkboxes: görev, yetki, tahkim, zorunlu arabuluculuk dava şartı, zamanaşımı, hak düşürücü süre, husumet, taraf ehliyeti, dava ehliyeti, hukuki yarar yokluğu, derdestlik, kesin hüküm, eksik harç/gider avansı warning, davanın belirsiz/hukuki dayanaktan yoksun olması, and other procedural objections.

**Bilirkişi raporuna itiraz types** must include: hesaplama hatası, eksik inceleme, dosya kapsamına aykırılık, delillerin değerlendirilmemesi, çelişkili tespit, uzmanlık alanı dışına çıkma, hukuki değerlendirme yapılması, belirsiz/açıklanmaya muhtaç tespit, ek rapor, yeni bilirkişi, bilirkişi heyeti, sözlü açıklama, and ek süre.

**Hukuk istinaf export controls** must require: reasoned judgment uploaded, service date entered, deadline in time, appealability confirmed, finality threshold checked, court fee and expense advance checked, appeal grounds selected, procedural/substantive objections indicated, request clear, and lawyer approval.

**İşçilik alacağı mediation controls** must require: mediation application status, final report uploaded, final report date, claim items included in mediation, party consistency with the report, no contradiction between claims and report, work-accident/occupational-disease exception check, and dava şartı deficiency risk check.

### 5.5 Heading presets and UYAP format

Court/office headings should be selected from presets, not typed as unconstrained free text:

- Genel dava: `... Nöbetçi Asliye Hukuk Mahkemesi Sayın Hâkimliği'ne`
- Cevap: `... Asliye Hukuk Mahkemesi Sayın Hâkimliği'ne` or the selected matter court such as `... İş Mahkemesi Sayın Hâkimliği'ne`
- Bilirkişi itiraz: `... Mahkemesi Sayın Hâkimliği'ne`
- Hukuk istinaf: `... Bölge Adliye Mahkemesi İlgili Hukuk Dairesi'ne Gönderilmek Üzere ... Mahkemesi Sayın Hâkimliği'ne`
- İşçilik alacağı: `... Nöbetçi İş Mahkemesi Sayın Hâkimliği'ne`; if no labor court exists, show a warning before selecting asliye hukuk as the competent court.

UYAP-ready output must be plain official petition formatting: centered heading, clear party block, separate subject/explanations/legal grounds/evidence/request/attachments headings, explicit signature area, no decorative colors or complex tables, and a final lawyer preview before upload. UDF generation must be tested against UYAP Editör and e-imza/m-imza flow before promising one-click filing.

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
9. A deterministic validator (Layer D) runs before export and checks required fields, court/office compatibility, SPEC-013 deadline provenance, non-AI claim amounts, fake deterministic facts, high-risk warning, lawyer approval, and contradictions between generated text and structured data.
10. No HukukAI system template may become `active` unless `schema`, required variables, deterministic-vs-AI field separation, export gates, 3-5 lawyer-reviewed sample outputs, validator tests, UYAP/export format tests, version, reviewing lawyer, riskLevel, and routing policy are recorded.
11. Tenant/büro-private templates are not exempt from risk, audit, routing, or export gates, but they must be labeled as bureau-provided and not as HukukAI lawyer-reviewed system templates.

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
11. `status='active'` is rejected unless activation gate fields are present.
12. High-risk templates reject filing-ready export unless lawyer review confirmation is present.
13. A tenant-private template can export only with risk level, audit trail, export gates, responsibility warning, and sensitive-data routing where applicable; it is never labeled HukukAI lawyer-reviewed.

## 9. Open questions

- Actual 3-5 anonymized sample output files per MVP template. **Partially addressed:** 8 real petition examples collected from Turkish law firm websites in `hukukai_sablon_ornekleri/`; structured section schemas, variables, and template bodies extracted to `packages/contracts/src/template-seeds/` (5 JSON fixtures + index). Genel dava dilekçesi still lacks a real example (both sources were SEO guides). Lawyer must still provide their own anonymized samples for final approval.
- Actual review metadata values for each approved sample/template: reviewing lawyer name, bar registration number or internal ID, review date, template version, approval scope, legal sources, approved AI-draftable sections, approved never-AI fields, export-gate approval, change note, and any limited-approval caveats.
- Template authoring format (Markdown+placeholders vs a structured editor / TipTap). **Resolved:** Markdown+placeholders (`{{variable}}`) with `<!-- AI:section_name -->` markers is sufficient. Real petition examples confirmed that structured `schema.sections` + `variables` + plain-text `body` covers all MVP template types without a visual editor.
- Whether tenant template sharing across a büro needs per-template permissions.
- Export library selection: `docx` npm package (programmatic, full control) vs `docxtemplater` (template-based, easier for non-technical template authoring).
- Prompt storage: store Layer B prompts in DB (per-template column) vs generate dynamically from `schema` + `variables` at runtime. **Resolved:** Dynamic generation from `schema` + `variables` is sufficient. Real petition section structures are regular enough that `buildLayerBPrompt()` in `petition-prompts.ts` handles all 5 MVP templates without per-template prompt storage.
- PDF generation method: LibreOffice headless (server-side, DOCX→PDF fidelity) vs Puppeteer (HTML→PDF, more styling control but less DOCX fidelity).
- Competitor research: whether to build a standalone crawler for dilekcehane.com public pages for taxonomy mapping, or rely on the existing `dilekce-sablonlari.md` catalog which already has a richer legal-specific taxonomy. **Answered:** Manual research completed. Dilekcehane.com targets B2C consumers (istifa, izin, okul, CIMER, vize) — out of scope for HukukAI's B2B avukat focus. Overlap is limited to family law and basic court filings. HukukAI's legal-specific depth (cevap, bilirkişi itiraz, istinaf, icra takip talebi) is its competitive moat. A standalone crawler is not needed; the existing catalog is richer. See `dilekce-sablonlari.md` §Competitor Research for the full gap analysis.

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
