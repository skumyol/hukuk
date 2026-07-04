# SPEC-011: Tenant Onboarding & Data Import

**Status:** draft
**Implements:** D30, `system-architecture.md` Layer 3/4
**Depends on:** SPEC-001 (domain), SPEC-002 (API), SPEC-005 (UDF batch), SPEC-006 (admin/roles), SPEC-008 (jobs)

> Implementation note: the CSV import API/worker path is implemented and DB-integration tested
> for `client`, `matter`, `party`, and `deadline`. The document batch import path is implemented
> and DB-integration tested for existing matters (presigned slots, server-verified SHA commit,
> dedupe, per-file failures, audit). `.udf` `meta.xml` matter/court-file suggestions are
> implemented as `needs_review` document status plus an audit event after worker indexing. The
> unfiled inbox remains open.

## 1. Purpose

How a law office becomes a working tenant and migrates its existing data off DavaProWeb/İcraPro/Excel/paper. Onboarding is **GTM-critical for the pilot** — switching cost is the biggest adoption barrier, so import must be low-friction and safe.

## 2. Scope

- **In scope:** tenant/admin bootstrap, guided onboarding, **CSV import** (clients, matters, parties, deadlines), **batch `.udf`/document import**, manual entry, validation, dedupe, dry-run preview, rollback.
- **Out of scope:** live UYAP sync (SPEC-003), the deadline engine (SPEC-013) — though imported deadlines route through `needs_review`.

## 3. Tenant bootstrap

1. We provision a tenant (name, `data_region`, package) and the first **admin** user (Kratos identity + `role_assignment`, SPEC-006).
2. Admin invites team (avukat/kâtip/stajyer/muhasebe).
3. A **guided onboarding checklist** in the UI: import clients → import matters → upload documents → set notification prefs → connect helper (UYAP). Progress is tracked per tenant.

## 4. CSV import

- **Entities:** `client`, `matter`, `party`, `deadline` (and later icra). One CSV per entity, or a workbook.
- **Column mapping UI:** the user maps their columns → our fields; mappings are saved as a reusable **import profile** (e.g. a "DavaProWeb export" profile).
- **Validation (pre-commit):** types, required fields, enum values, TCKN/VKN checksum, date formats, money → kuruş; bad rows are reported with row+reason, **not** silently dropped.
- **Dedupe:** match on natural keys (client by TCKN/VKN+name; matter by reference_code/esas no) → skip/merge/create, user-chosen.
- **Dry-run preview:** every import first runs as a **preview** (counts: create/update/skip/error) the user approves before commit.
- **Commit:** runs as a job (SPEC-008), tenant-scoped (RLS), idempotent (re-running the same file with the same idempotency key doesn't duplicate), fully audited. A failed batch is atomic per-entity or resumable.

## 5. Document / UDF batch import

- Bulk-upload a folder of PDFs/DOCX/**`.udf`** (or a ZIP). Each file → the ingestion pipeline (SPEC-005): extract → OCR → chunk → embed → index.
- **`.udf`** files parse natively (SPEC-005 §5); `meta.xml` fields may **suggest** matter/court_file links as `needs_review`.
- Large batches are chunked into jobs with progress; failures are per-file (one bad file doesn't fail the batch).
- Imported docs attach to a matter (by mapping) or land in an "unfiled" inbox for the user to assign.

## 6. Imported deadlines & safety

- Any imported `deadline` is created `source='manual'` if the user attests it, or `needs_review` if derived/uncertain. The engine never auto-confirms a legally binding date from an import.
- Imported money is kuruş; imported amounts that can't be validated are flagged, not guessed.

## 7. Validation rules & invariants

1. Import is tenant-scoped (RLS); no cross-tenant write.
2. **Dry-run preview before any commit**; the user approves create/update/skip counts.
3. Bad rows/files are reported (row/file + reason), never silently dropped.
4. Re-running the same import (idempotency key) does not duplicate.
5. Every import batch is audited (who, what file, counts).
6. Imported binding deadlines are `manual`(attested) or `needs_review` — never silently `confirmed` from a derived value.

## 8. Acceptance criteria (testable)

1. A DavaProWeb-style CSV maps via the UI and previews correct create/update/skip/error counts.
2. A row with an invalid TCKN is reported, not imported; the rest import.
3. Re-uploading the same CSV produces zero duplicates (dedupe + idempotency).
4. A folder of mixed PDF/DOCX/`.udf` imports; a corrupt file fails alone, the batch completes.
5. A `.udf` with `meta.xml` suggests a matter link as `needs_review`.
6. Every import writes an `audit_event`; the dry-run makes no writes.

## 9. Open questions

- Known competitor export formats (DavaProWeb/İcraPro/UYAP) — obtain real samples to build import profiles.
- Whether to offer a white-glove migration (we import for the pilot) vs self-serve.
- Mapping of icra fields (deferred with the icra phase).
