# SPEC-001: Data Model & Row-Level Security

**Status:** draft
**Implements:** ADR-004 (RLS multi-tenancy), ADR-007 (money/ledger), `system-architecture.md` Layers 1 & 4 (D3/D4/D7/D13)
**Depends on:** none (this is the keystone; SPEC-002+ build on it)

## 1. Purpose

Defines the PostgreSQL schema for the dava-yönetimi MVP: tables, columns, types, constraints, indexes, and the Row-Level Security model that enforces tenant isolation. This is the foundation every other spec references. SQL is the source of truth; the ORM (Drizzle recommended, see §7) mirrors it.

## 2. Scope

- **In scope:** all dava-core entities (identity/tenancy, clients, matters, parties, court files, hearings, deadlines, tasks, notes, documents, AI records, UYAP jobs, finance/ledger, audit/consent/retention), the RLS pattern, enums, conventions, and migration approach.
- **Dormant (defined, not active in MVP UI):** icra entities — included so dava→icra is additive (§6.10).
- **Out of scope:** API shapes (SPEC-002), UYAP message formats (SPEC-003), AI runtime contracts (SPEC-004), document pipeline stages (SPEC-005). This spec defines the *tables* those features read/write, not their behavior.

## 3. Conventions (apply to every table)

- **PostgreSQL 16+** with extensions: `pgcrypto` (UUIDs), `vector` (pgvector), built-in `pg_trgm` for fuzzy/trigram if needed. FTS uses built-in `tsvector`.
- **Primary key:** `id uuid primary key default gen_random_uuid()`.
- **Tenancy:** every tenant-owned table has `tenant_id uuid not null references tenant(id)`. Global/reference tables (court catalog, mevzuat cache) are exempt and explicitly marked.
- **Timestamps:** `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (touched by trigger or app).
- **Soft delete:** `deleted_at timestamptz` (null = live). A `legal_hold boolean not null default false` blocks hard-delete. Hard delete is a scheduled, audited job, never a direct API call.
- **Money:** integer **kuruş** as `bigint` (`*_kurus` suffix). Rates/percentages as `numeric(9,6)`. Never `float`/`double`. Currency column `currency char(3) not null default 'TRY'` where amounts appear.
- **Enums:** PostgreSQL `enum` types (listed in §4); extend via migration. Names are lowercase snake.
- **Naming:** tables singular snake_case (`court_file`), FKs `<entity>_id`, booleans `is_`/`has_`/`requires_`, timestamps `_at`.
- **Money/amounts never null** where an amount is conceptually required; default `0`.
- **Audit:** state-changing writes also emit an `audit_event` (§6.9) in the same transaction.

## 4. Enumerated types

```sql
create type package_code      as enum ('starter','growth','enterprise');
create type user_role         as enum ('admin','avukat','katip','stajyer','muhasebe');
create type client_kind       as enum ('person','organization');
create type matter_kind       as enum ('litigation','advisory','mediation','enforcement');
create type matter_status     as enum ('open','waiting','closed','archived');
create type party_role        as enum ('davaci','davali','vekil','muvekkil','ucuncu_kisi','tanik','bilirkisi');
create type judicial_branch   as enum ('hukuk','ceza','idare','vergi','icra','anayasa','bolge_adliye','yargitay','danistay');
create type deadline_source   as enum ('manual','uyap','uets','ai_suggested');
create type deadline_confirm  as enum ('confirmed','needs_review');
create type task_status       as enum ('todo','in_progress','blocked','done','cancelled');
create type note_type         as enum ('legal_source','operational');
create type doc_status        as enum ('uploaded','processing','ready','failed','quarantined');
create type doc_source_kind   as enum ('upload','uyap','uets','generated');
create type job_kind          as enum ('document_process','uyap_portal_assist','uyap_document_send','uyap_query','uets_ingest','ai_run','export','backup');
create type job_status        as enum ('draft','queued','awaiting_user','running','succeeded','failed','cancelled');
create type ai_data_class     as enum ('public','private');
create type ai_verification   as enum ('verified','warning','rejected','unverified');
create type ledger_entry_type as enum ('fee','expense','collection','adjustment','reversal');
create type consent_scope     as enum ('cloud_ai','cloud_ocr','data_processing','marketing');
```

## 5. RLS pattern (the load-bearing rule — ADR-004)

Every tenant-owned table follows the **same** policy. The app connects as an unprivileged role (no `BYPASSRLS`); each request sets the tenant on its transaction.

```sql
-- per request / job, inside the transaction:
set local app.current_tenant = '<tenant-uuid>';

-- per tenant-owned table (template):
alter table <t> enable row level security;
alter table <t> force row level security;

create policy <t>_tenant_isolation on <t>
  using      (tenant_id = current_setting('app.current_tenant')::uuid)
  with check (tenant_id = current_setting('app.current_tenant')::uuid);
```

Rules:
- `FORCE` so even the table owner is subject to the policy.
- `using` guards reads/updates/deletes; `with check` guards inserts/updates (can't write another tenant's `tenant_id`).
- A migration lint (§7) **fails CI** if any new tenant-owned table lacks `enable+force RLS` and a policy.
- Global tables (`court_catalog`, `mevzuat_cache`) have **no** `tenant_id` and **no** RLS (public reference data).
- Soft-deleted rows stay visible to the owning tenant (filtered in queries by `deleted_at is null`), not via RLS.

## 6. Tables

> Notation: `PK` primary key, `FK→` foreign key, `U` unique, `IX` index. All tenant-owned tables carry `tenant_id` + the §5 policy + the §3 timestamp/soft-delete columns (omitted below for brevity unless notable).

### 6.1 Identity & tenancy

**`tenant`** *(root; not tenant-scoped itself)*
- `id` PK · `name text not null` · `data_region text not null default 'eu'` · `package_code package_code not null default 'starter'` · `is_active boolean not null default true`
- timestamps. No RLS (root table; access controlled at app/admin layer).

**`app_user`**
- `id` PK · `tenant_id` FK→tenant · `email citext not null` · `display_name text not null` · `is_active boolean not null default true` · `last_login_at timestamptz`
- `U (tenant_id, email)`. RLS on. (Auth credentials live in the auth system, not here — D8; this is the profile/membership row.)

**`role_assignment`**
- `id` PK · `tenant_id` FK→tenant · `user_id` FK→app_user · `role user_role not null`
- `U (tenant_id, user_id, role)`. RLS on. (A user may hold multiple roles.)

**`permission_grant`** *(optional fine-grain beyond role)*
- `id` PK · `tenant_id` · `user_id` FK→app_user · `scope text not null` *(e.g. `uyap_job:confirm`,`finance:read`)* · `effect char(1) not null default 'A'` *(A=allow,D=deny)*
- `U (tenant_id, user_id, scope)`. RLS on.

### 6.2 Clients & matters

**`client` (müvekkil)** — KVKK data subject
- `id` PK · `tenant_id` · `kind client_kind not null` · `display_name text not null` · `tckn_enc bytea` *(envelope-encrypted, ADR-005/D10)* · `vkn text` *(vergi no, org)* · `email citext` · `phone text` · `address text` · `notes text`
- `IX (tenant_id, display_name)`. RLS on.

**`matter` (dava/dosya)** — the core aggregate
- `id` PK · `tenant_id` · `client_id` FK→client · `title text not null` · `kind matter_kind not null` · `status matter_status not null default 'open'` · `owner_user_id` FK→app_user · `opened_on date` · `reference_code text` *(internal file no)*
- `IX (tenant_id, status)`, `IX (tenant_id, owner_user_id)`, `U (tenant_id, reference_code)`. RLS on.

**`matter_assignment`** — team on a matter
- `id` PK · `tenant_id` · `matter_id` FK→matter · `user_id` FK→app_user · `role_on_matter text` *(e.g. lead, support)*
- `U (tenant_id, matter_id, user_id)`. RLS on.

### 6.3 Parties & court file

**`party` (taraf)**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `role party_role not null` · `display_name text not null` · `is_client boolean not null default false` *(true ⇒ links our müvekkil)* · `client_id` FK→client *(nullable)* · `tckn_enc bytea` · `vkn text` · `contact text`
- `IX (tenant_id, matter_id)`. RLS on.

**`court_file` (mahkeme dosyası)** — UYAP-side identity of a matter
- `id` PK · `tenant_id` · `matter_id` FK→matter · `esas_no text` *(e.g. 2026/123)* · `karar_no text` · `court_name text` · `court_unit text` *(daire/mahkeme no)* · `branch judicial_branch` · `uyap_file_ref text` *(opaque UYAP id when known)* · `opened_on date` · `status text`
- `IX (tenant_id, matter_id)`, `IX (tenant_id, esas_no)`. RLS on. *(A matter may have >1 court_file across instances.)*

### 6.4 Calendar: hearings, interim decisions, deadlines, tasks

**`hearing` (duruşma)**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `court_file_id` FK→court_file *(nullable)* · `scheduled_at timestamptz not null` · `location text` · `kind text` *(duruşma/keşif/e-duruşma)* · `outcome text` · `source deadline_source not null default 'manual'`
- `IX (tenant_id, scheduled_at)`. RLS on.

**`interim_decision` (ara karar)**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `hearing_id` FK→hearing *(nullable)* · `decided_on date` · `text text not null` · `action_required boolean not null default false`
- RLS on.

**`deadline` (süre)**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `label text not null` · `due_at timestamptz not null` · `basis text` *(HMK/CMK/İYUK madde ref where computed)* · `source deadline_source not null default 'manual'` · `confirmation deadline_confirm not null default 'needs_review'` · `completed_at timestamptz` · `created_by_user_id` FK→app_user · `created_by_job_id` FK→job *(nullable; if uyap/uets/ai produced it)*
- `IX (tenant_id, due_at) where completed_at is null and deleted_at is null` *(partial: the "what's due" hot path)*, `IX (tenant_id, confirmation)`. RLS on.
- **Invariant:** a deadline from `uyap|uets|ai_suggested` is created with `confirmation='needs_review'`; only a user action sets `confirmed`.

**`task`**
- `id` PK · `tenant_id` · `matter_id` FK→matter *(nullable; some tasks are office-level)* · `title text not null` · `status task_status not null default 'todo'` · `assignee_user_id` FK→app_user · `due_at timestamptz` · `priority smallint not null default 0`
- `IX (tenant_id, assignee_user_id, status)`. RLS on.

### 6.5 Notes

**`note`**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `author_user_id` FK→app_user · `type note_type not null default 'legal_source'` · `body text not null`
- `IX (tenant_id, matter_id)`. RLS on.
- **Invariant (ADR/AI):** `operational` notes may influence AI tone/decisions but are **never** surfaced as citations; only `legal_source` content is citable.

### 6.6 Documents & citations

**`document`**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `source_kind doc_source_kind not null default 'upload'` · `original_filename text not null` · `mime_type text` · `byte_size bigint` · `content_sha256 char(64)` · `storage_key text not null` *(S3-compatible object key)* · `status doc_status not null default 'uploaded'` · `page_count int` · `uploaded_by_user_id` FK→app_user · `processing_job_id` FK→job
- `IX (tenant_id, matter_id)`, `IX (tenant_id, status)`, `U (tenant_id, content_sha256)` *(dedupe within tenant)*. RLS on.

**`document_version`**
- `id` PK · `tenant_id` · `document_id` FK→document · `version int not null` · `storage_key text not null` · `content_sha256 char(64)` · `note text`
- `U (tenant_id, document_id, version)`. RLS on.

**`document_chunk`** — unit of retrieval (FTS + vector)
- `id` PK · `tenant_id` · `document_id` FK→document · `chunk_index int not null` · `page int` · `text text not null` · `token_count int` · `tsv tsvector` · `embedding vector(1024)` *(dim per chosen model; nullable until embedded)* · `embedding_model_version text`
- `U (tenant_id, document_id, chunk_index)`; `IX gin (tsv)`; vector index `ivfflat`/`hnsw` on `embedding` (created per tenant-scale; see §7). RLS on.

**`citation_span`** — where an AI claim points
- `id` PK · `tenant_id` · `ai_run_id` FK→ai_run · `document_id` FK→document · `chunk_id` FK→document_chunk *(nullable)* · `page int` · `snippet text` · `verification ai_verification not null default 'unverified'`
- `IX (tenant_id, ai_run_id)`. RLS on.

### 6.7 AI records (provenance — ADR-005)

**`ai_run`**
- `id` PK · `tenant_id` · `matter_id` FK→matter *(nullable)* · `user_id` FK→app_user · `mode text not null` *(qa|draft|missing_doc_check|...)* · `data_class ai_data_class not null` · `provider text` · `model text` · `region text` · `masked boolean not null default false` · `consent_id` FK→consent_record *(nullable; required when data_class='private' & external)* · `prompt_tokens int` · `completion_tokens int` · `confidence numeric(4,3)` · `status text` *(answered|rejected)* · `answer text`
- `IX (tenant_id, matter_id)`, `IX (tenant_id, created_at)`. RLS on.
- **Invariant:** if `data_class='private'` and provider is external, then `masked=true` **and** `consent_id is not null` (enforced in app + a CHECK where feasible).

**`ai_claim`** — sentence-level verification (hallucination guard)
- `id` PK · `tenant_id` · `ai_run_id` FK→ai_run · `claim_text text not null` · `verification ai_verification not null default 'unverified'` · `reason text`
- RLS on.

### 6.8 UYAP & UETS jobs (Layer 5)

**`job`** — the shared operational backbone (all async/long work)
- `id` PK · `tenant_id` · `kind job_kind not null` · `status job_status not null default 'queued'` · `matter_id` FK→matter *(nullable)* · `payload jsonb not null default '{}'` · `result_ref text` · `error text` · `attempts int not null default 0` · `requires_user_confirmation boolean not null default false` · `confirmed_by_user_id` FK→app_user *(nullable)* · `confirmed_at timestamptz` · `created_by_user_id` FK→app_user · `started_at timestamptz` · `finished_at timestamptz`
- `IX (tenant_id, status, kind)`, `IX (tenant_id, created_at)`. RLS on.
- **Invariant (ADR-002):** a UYAP-affecting job (`uyap_document_send`, certain `uyap_portal_assist`) has `requires_user_confirmation=true` and cannot move to `running` without `confirmed_by_user_id`.

**`uyap_artifact`** — files/results returned by a UYAP/UETS job
- `id` PK · `tenant_id` · `job_id` FK→job · `kind text` *(downloaded_file|receipt|query_result)* · `storage_key text` · `document_id` FK→document *(nullable; when an artifact becomes a document)* · `meta jsonb`
- `IX (tenant_id, job_id)`. RLS on.

### 6.9 Audit, consent, retention (compliance)

**`audit_event`** — append-only (ADR-004/D10)
- `id` PK · `tenant_id` · `actor_user_id` FK→app_user *(nullable for system)* · `action text not null` *(e.g. `matter.created`,`uyap_job.confirmed`,`document.exported`)* · `resource_type text not null` · `resource_id uuid` · `occurred_at timestamptz not null default now()` · `metadata jsonb not null default '{}'` · `prev_hash text` · `row_hash text`
- `IX (tenant_id, occurred_at)`, `IX (tenant_id, resource_type, resource_id)`. RLS on (read); **app role has INSERT only** (no UPDATE/DELETE grant). Optional hash-chain (`prev_hash`→`row_hash`) for tamper-evidence.

**`consent_record`** (KVKK açık rıza)
- `id` PK · `tenant_id` · `subject_client_id` FK→client *(nullable; tenant-level consents allowed)* · `scope consent_scope not null` · `granted boolean not null` · `granted_by_user_id` FK→app_user · `granted_at timestamptz not null default now()` · `revoked_at timestamptz` · `text_ref text` *(which aydınlatma metni/version)*
- `IX (tenant_id, scope)`. RLS on.

**`retention_policy`**
- `id` PK · `tenant_id` · `resource_type text not null` · `retain_days int` · `action text` *(archive|hard_delete)* · `is_active boolean not null default true`
- RLS on. Drives the scheduled imha/retention job.

### 6.10 İcra (dormant — defined so dava→icra is additive)

Created in schema but inactive in MVP UI. Money obeys §3/ADR-007; balances are **derived from `ledger_entry`**, never stored.

**`enforcement_file` (icra dosyası)**
- `id` PK · `tenant_id` · `matter_id` FK→matter · `creditor_party_id` FK→party · `debtor_party_id` FK→party · `icra_dairesi text` · `dosya_no text` · `principal_kurus bigint not null default 0` · `interest_rate numeric(9,6)` · `interest_type text` *(yasal|avans|temerrut)* · `interest_start_date date` · `stage text` *(preparation|submitted|served|collection|closed)*
- `IX (tenant_id, matter_id)`. RLS on.

### 6.11 Finance & ledger (dava-side now; icra reuses it)

**`ledger_account`** — one per matter and/or client cari
- `id` PK · `tenant_id` · `matter_id` FK→matter *(nullable)* · `client_id` FK→client *(nullable)* · `name text not null`
- RLS on.

**`ledger_entry`** — append-only money movements (ADR-007); balances are `sum()` over entries
- `id` PK · `tenant_id` · `account_id` FK→ledger_account · `entry_type ledger_entry_type not null` · `amount_kurus bigint not null` · `currency char(3) not null default 'TRY'` · `occurred_at timestamptz not null default now()` · `value_date date` · `source_ref text` · `memo text` · `created_by_user_id` FK→app_user · `reversal_of_id` FK→ledger_entry *(nullable; corrections are reversals, never updates)*
- `IX (tenant_id, account_id, occurred_at)`. RLS on. **No UPDATE/DELETE** in normal flow (correct via reversal).

### 6.12 Global reference (no tenant_id, no RLS)

**`court_catalog`** — courts/units lookup · **`mevzuat_cache`** — fetched legislation text with `fetched_at`, `version_label`, `source_url` (freshness stamping, Layer 8). Public, non-PII.

## 7. Tooling & migrations

- **Migration tool:** versioned, forward-only SQL migrations. **Recommended: Drizzle** (SQL-first, typed, plays well with raw RLS DDL). Prisma acceptable but RLS needs raw SQL escape hatches. *(Decision flagged in §9.)*
- **RLS lint:** a CI check enumerates tenant-owned tables and **fails** if any lacks `rowsecurity=true`, `forcerowsecurity=true`, and a policy. (Query `pg_tables`/`pg_policies`.)
- **Vector index:** start without an ANN index (exact scan fine at pilot volume); add `hnsw`/`ivfflat` on `document_chunk.embedding` when chunk counts grow. Per-tenant filtering happens via RLS before the vector scan.
- **FTS:** Turkish config + `unaccent`; `document_chunk.tsv` maintained by trigger. (Turkish lemmatization is a Layer-6 concern, SPEC-005.)
- **Pooling:** PgBouncer in transaction mode is compatible with `SET LOCAL app.current_tenant` because it's transaction-scoped — verify pinning in the foundation spike (ADR-004 open question).

## 8. Acceptance criteria (testable)

1. **Isolation:** with `app.current_tenant=A`, no query returns or mutates any row where `tenant_id=B`, across **every** tenant-owned table. (Automated negative test, CI gate.)
2. **Context leak:** reusing a pooled connection across two transactions with different tenants shows no bleed.
3. **RLS coverage:** the lint passes — every tenant-owned table has `enable+force RLS` + a policy; global tables (`court_catalog`,`mevzuat_cache`) have none by design.
4. **No float money:** no monetary column is `float/double`; all are `bigint` kuruş or `numeric` rate. (Schema assertion test.)
5. **Audit immutability:** the app DB role can INSERT into `audit_event` but UPDATE/DELETE are denied.
6. **Deadline confirmation:** inserting a deadline with `source in (uyap,uets,ai_suggested)` yields `confirmation='needs_review'`; confirming requires a user.
7. **Soft delete:** setting `deleted_at` hides rows from default queries; `legal_hold=true` blocks the hard-delete job.
8. **Migrations:** a fresh DB built only from migrations matches this spec; re-running migrations is idempotent.
9. **AI provenance invariant:** an `ai_run` with `data_class='private'` + external provider cannot persist with `masked=false` or null `consent_id`.

## 9. Open questions

- **ORM choice:** Drizzle (recommended) vs Prisma — confirm before Slice 0 coding.
- **Embedding dimension:** `vector(1024)` assumes an e5-large-class model; finalize with the AI model choice (ADR-005 sign-off) — changing dim is a migration + re-embed.
- **Hash-chain on `audit_event`:** ship in MVP or defer? (Append-only grants are mandatory either way.)
- **Multi-tenant membership:** can one `app_user` belong to multiple tenants (büro + personal)? Current model is one tenant per user row; revisit if needed.
- **Encryption of `tckn_enc`/identifiers:** confirm the envelope-encryption column strategy with D10 (per-tenant data key).
