# SPEC-002: API Contract — Dava Core (Slice 1)

**Status:** draft
**Implements:** `system-architecture.md` D11/D12 (contract-first RPC), Layers 3 & 4
**Depends on:** SPEC-001 (data model)

## 1. Purpose

Defines the typed RPC surface the web app calls for dava-core: clients, matters, parties, court files, hearings, deadlines, tasks, notes — plus the shared envelope, auth, error model, and pagination. These contracts live in `packages/contracts` as the single source of truth (web + api import them); a parity test asserts the API handlers match.

## 2. Scope

- **In scope:** request/response shapes, method list, auth/permission mapping, errors, pagination, idempotency for Slice 1 dava-core CRUD + list/read.
- **Out of scope:** documents (SPEC-005), AI (SPEC-004), UYAP jobs (SPEC-003), finance/ledger methods (later), realtime/streaming (SPEC-004 covers AI streaming).

## 3. Transport & envelope

- **Transport:** HTTPS. JSON request/response. Typed RPC (tRPC-style) for web↔api; an **OpenAPI** view is generated for the helper/external consumers.
- **Method naming:** `<resource>.<action>`, e.g. `matter.create`, `deadline.list`.
- **Auth:** every call (except `health.*`) requires a valid JWT (D8) in `Authorization: Bearer`. The server derives `tenant_id`, `user_id`, `roles` from claims and sets `app.current_tenant` for the request transaction (SPEC-001 §5). Clients never pass `tenant_id` — it is always taken from the token.
- **Success envelope:** `{ "ok": true, "data": <result> }`.
- **Error envelope:** `{ "ok": false, "error": { "code": <ErrorCode>, "message": <string>, "details"?: <object> } }`.
- **Idempotency:** mutating methods accept an optional `Idempotency-Key` header; the server dedupes retries within 24h.

## 4. Error model

| code                 | meaning                                                                                | HTTP |
| -------------------- | -------------------------------------------------------------------------------------- | ---- |
| `UNAUTHENTICATED`  | missing/invalid token                                                                  | 401  |
| `FORBIDDEN`        | authenticated but lacks permission                                                     | 403  |
| `NOT_FOUND`        | resource absent **or not in tenant** (do not distinguish — avoid tenant probing) | 404  |
| `VALIDATION_ERROR` | bad input; `details.fields[]` lists problems                                          | 422  |
| `CONFLICT`         | unique/version conflict (e.g. duplicate reference_code)                                | 409  |
| `RATE_LIMITED`     | too many requests                                                                      | 429  |
| `INTERNAL`         | unexpected                                                                             | 500  |

Validation uses a shared schema lib (Zod) defined in `packages/contracts`; the same schema validates on the client and server.

## 5. Permissions (RBAC → method)

Enforced in middleware **and** backed by RLS (SPEC-001). Baseline:

| Role         | Can                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `admin`    | everything in tenant, incl. user/role management                                                                                  |
| `avukat`   | full dava-core read/write; confirm deadlines; (UYAP confirm, finance — later specs)                                              |
| `katip`    | create/update matters, parties, hearings, deadlines (as `needs_review`), tasks, notes; **no** delete, **no** finance |
| `stajyer`  | read + create notes/tasks; no delete; no finance                                                                                  |
| `muhasebe` | read matters; finance (later spec); no case edits                                                                                 |

Each method below lists `perm:` the scope it requires.

## 6. Common types (from SPEC-001 / domain)

```ts
type UUID = string;            // uuid v4
type ISODateTime = string;     // RFC3339
type Money = { amountKurus: number; currency: 'TRY' };
// amountKurus is an INTEGER number of kuruş on the wire. DB + domain store it as bigint (ADR-007);
// the wire uses a JS number because kuruş values are well within 2^53 (≈ ₺90 trillion). Never fractional,
// never a float TL amount. Servers MUST validate Number.isSafeInteger(amountKurus). If a value could ever
// exceed 2^53 (it cannot for TRY case work), switch this field to a decimal string.
type Page<T> = { items: T[]; nextCursor: string | null; total?: number };
type ListParams = { cursor?: string; limit?: number /*≤100, default 25*/; q?: string; sort?: string };
```

Cursor pagination (opaque cursor) is the default for all `.list` methods.

## 7. Methods

### 7.1 Session / health

- `health.ping` → `{ ok: true, uptimeSeconds: number }` *(no auth)*
- `session.me` → `{ user: { id, displayName, email }, tenant: { id, name, packageCode }, roles: UserRole[] }` · perm: authenticated

### 7.2 Clients (müvekkil)

- `client.create` `{ kind, displayName, tckn?, vkn?, email?, phone?, address?, notes? }` → `{ id, createdAt }` · perm: `client:write`
- `client.get` `{ id }` → `Client` · perm: `client:read`
- `client.update` `{ id, ...patch }` → `Client` · perm: `client:write`
- `client.list` `ListParams` → `Page<ClientSummary>` · perm: `client:read`
- `client.archive` `{ id }` → `{ id, deletedAt }` *(soft delete)* · perm: `client:delete`

### 7.3 Matters (dava)

- `matter.create` `{ clientId, title, kind, reference_code?, ownerUserId?, openedOn? }` → `{ id, createdAt }` · perm: `matter:write`
- `matter.get` `{ id }` → `Matter` *(includes counts: parties, hearings, openDeadlines)* · perm: `matter:read`
- `matter.update` `{ id, title?, status?, ownerUserId?, reference_code? }` → `Matter` · perm: `matter:write`
- `matter.list` `ListParams & { status?, ownerUserId?, kind? }` → `Page<MatterSummary>` · perm: `matter:read`
- `matter.archive` `{ id }` → `{ id, deletedAt }` · perm: `matter:delete`
- `matter.assign` `{ matterId, userId, roleOnMatter? }` → `{ ok }` · perm: `matter:write`

### 7.4 Parties (taraf)

- `party.add` `{ matterId, role, displayName, isClient?, clientId?, tckn?, vkn?, contact? }` → `{ id }` · perm: `matter:write`
- `party.update` `{ id, ...patch }` → `Party` · perm: `matter:write`
- `party.list` `{ matterId }` → `Party[]` · perm: `matter:read`
- `party.remove` `{ id }` → `{ id, deletedAt }` · perm: `matter:write`

### 7.5 Court files (mahkeme dosyası)

- `courtFile.add` `{ matterId, esasNo?, courtName?, courtUnit?, branch?, openedOn? }` → `{ id }` · perm: `matter:write`
- `courtFile.update` `{ id, ...patch }` → `CourtFile` · perm: `matter:write`
- `courtFile.list` `{ matterId }` → `CourtFile[]` · perm: `matter:read`

### 7.6 Hearings (duruşma) & interim decisions

- `hearing.add` `{ matterId, courtFileId?, scheduledAt, location?, kind? }` → `{ id }` · perm: `matter:write`
- `hearing.update` `{ id, scheduledAt?, location?, outcome? }` → `Hearing` · perm: `matter:write`
- `hearing.list` `{ matterId? , fromAt?, toAt? }` → `Page<Hearing>` *(calendar range)* · perm: `matter:read`
- `interimDecision.add` `{ matterId, hearingId?, decidedOn, text, actionRequired? }` → `{ id }` · perm: `matter:write`

### 7.7 Deadlines (süre)

- `deadline.add` `{ matterId, label, dueAt, basis?, source? }` → `{ id, confirmation }` · perm: `matter:write`
  - **Invariant:** if `source ∈ {uyap,uets,ai_suggested}` ⇒ stored `confirmation='needs_review'`; manual user-created defaults `confirmed`.
- `deadline.confirm` `{ id }` → `{ id, confirmation: 'confirmed' }` · perm: `deadline:confirm` (avukat/admin)
- `deadline.complete` `{ id }` → `{ id, completedAt }` · perm: `matter:write`
- `deadline.list` `ListParams & { matterId?, dueBefore?, onlyOpen?, confirmation? }` → `Page<Deadline>` · perm: `matter:read`
  - Default sort: `dueAt asc`, open + not deleted (the "what's due" view).

### 7.8 Tasks

- `task.create` `{ matterId?, title, assigneeUserId?, dueAt?, priority? }` → `{ id }` · perm: `task:write`
- `task.update` `{ id, status?, assigneeUserId?, dueAt?, priority? }` → `Task` · perm: `task:write`
- `task.list` `ListParams & { assigneeUserId?, status?, matterId? }` → `Page<Task>` · perm: `task:read`

### 7.9 Notes

- `note.add` `{ matterId, type, body }` → `{ id }` · perm: `note:write`
- `note.list` `{ matterId, type? }` → `Page<Note>` · perm: `note:read`
  - `operational` notes are returned to staff UI but are flagged `citable:false` (never surfaced as AI citations — see SPEC-004).

### 7.10 Dashboard

- `dashboard.summary` → `{ metrics: {openMatters, hearingsToday, deadlinesAtRisk, ...}, workQueue: WorkQueueItem[] }` · perm: `matter:read` *(replaces the scaffold `mockDashboard`)*

## 8. Validation rules & invariants

1. `tenant_id` is **never** accepted from the client; always from the token.
2. All amounts are `Money` (kuruş); reject float.
3. `deadline` source/confirmation invariant (§7.7).
4. `NOT_FOUND` is returned identically for "absent" and "other tenant" — no existence leak.
5. Every mutating method writes an `audit_event` (action = `<resource>.<verb>`).
6. List limit ≤ 100; server clamps.
7. Soft-deleted resources are excluded from `.list`/`.get` unless an explicit `includeArchived` flag (admin only) is set.

## 9. Acceptance criteria (testable)

1. Contract-parity test: every method in `packages/contracts` has a handler with matching input/output schemas; CI fails on drift.
2. An unauthenticated call to any non-`health` method returns `UNAUTHENTICATED`.
3. A `katip` calling a delete/finance method returns `FORBIDDEN`.
4. Cross-tenant `*.get` by a valid id from another tenant returns `NOT_FOUND` (not `FORBIDDEN`).
5. Creating a `deadline` with `source='uyap'` returns `confirmation:'needs_review'`.
6. Passing a float amount anywhere returns `VALIDATION_ERROR`.
7. Every successful mutation produces exactly one `audit_event`.
8. `.list` honors cursor pagination and never returns >limit.

## 10. Open questions

- tRPC vs. a hand-rolled typed RPC + OpenAPI generator — confirm with the team (recommend tRPC for web↔api + `trpc-openapi` for the external view).
- Optimistic concurrency: add `version`/`updatedAt` precondition on `*.update`? (Recommend `If-Unmodified-Since`-style `updatedAt` check on matter/client.)
- Bulk endpoints (e.g. `deadline.bulkConfirm`) — defer until UYAP ingestion (SPEC-003) creates batches.
