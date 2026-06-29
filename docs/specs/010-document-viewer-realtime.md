# SPEC-010: Document Viewer & Real-Time Web Updates

**Status:** draft
**Implements:** D26 (real-time/SSE), D27 (document viewer), `system-architecture.md` Layer 9
**Depends on:** SPEC-001 (document/chunk), SPEC-004 (citations), SPEC-005 (page-aware chunks), SPEC-008 (job events)

## 1. Purpose

Two web-surface pieces the rest of the system implies but no spec covered: (a) viewing a source document at the page an AI citation points to, and (b) pushing live updates (job done, notification, UYAP completion) to the browser without polling.

---

# Part A — Document Viewer (D27)

## A1. Decision

**PDF.js** in-browser viewer, page-anchored. AI citations are `documentId` + `page` (+ snippet) (SPEC-004); clicking one opens the document at that page with the snippet highlighted. Non-PDF originals (DOCX/UDF) are viewed via their generated/normalized PDF rendition or extracted text with page markers.

## A2. Behavior

- **Open at page:** `viewer.open({ documentId, page?, highlight? })` loads the file from object storage via a **short-lived presigned GET** (tenant-scoped; never a public URL).
- **Citation deep-link:** an AI answer's citation chip → opens the viewer at the cited page, scrolls to and highlights the snippet (best-effort text match).
- **Navigation:** page thumbnails, jump-to-page, search-in-document (uses the already-extracted text from SPEC-005, not re-OCR).
- **Low-confidence pages** (SPEC-005 §4b) are visibly marked in the viewer so users know to verify.
- **Annotations:** out of scope for MVP (note as future); MVP is read + highlight only.

## A3. Rules

1. Document bytes are served only via short-lived, tenant-scoped presigned URLs; no document is ever public.
2. The viewer requests are authorized (the user can access that matter's documents).
3. Opening a document is audited (`document.viewed`) when it matters for KVKK access logs.

---

# Part B — Real-Time Web Updates (D26)

## B1. Decision

**Server-Sent Events (SSE)** from the API to the browser. SSE (not WebSocket) because the traffic is server→client, it passes cleanly through Caddy/HTTP, auto-reconnects, and WS is already reserved for the helper bridge (SPEC-003) and AI token streaming (SPEC-004). The browser uses events to **invalidate TanStack Query caches**, not to carry full state.

## B2. Channel & events

- `GET /events` (SSE, authenticated) opens a per-user stream scoped to the user's tenant.
- Event types:
```ts
type WebEvent =
  | { type:'job.updated'; jobId:UUID; kind:JobKind; status:JobStatus }
  | { type:'document.updated'; documentId:UUID; status:DocStatus }
  | { type:'notification.created'; notificationId:UUID }
  | { type:'deadline.changed'; deadlineId:UUID }
  | { type:'ping' };   // keep-alive
```
- The client maps each event to a query invalidation (e.g. `job.updated` → refetch the jobs list + that job; `notification.created` → refetch unread count).

## B3. Delivery

- The API publishes events when state changes (job transitions from SPEC-008, notifications from SPEC-009, document status from SPEC-005). MVP: in-process pub/sub fan-out to connected SSE clients; a Postgres `LISTEN/NOTIFY` or lightweight broker bridges the **worker** process to the **api** process so worker-driven changes reach connected browsers.
- **Known trade-off (`LISTEN/NOTIFY` is fire-and-forget):** if the `api` process is down when a `NOTIFY` fires, that event is **lost** — there's no queue. This is acceptable because events are *hints*, not the source of truth: on (re)connect the client refetches via normal RLS-scoped APIs and reconciles. Durable delivery (outbox + per-client cursor) is a post-MVP upgrade if needed; the **canonical state always lives in Postgres**, never in the event stream.
- Heartbeat `ping` every ~25s; client auto-reconnects with `Last-Event-ID` to resume.

## B4. Rules

1. An SSE stream only emits events for the authenticated user's tenant (no cross-tenant leakage).
2. Events carry **ids/status only** — never PII payloads; the client refetches through normal RLS-scoped APIs.
3. Reconnection is automatic and idempotent (events are hints, not the source of truth).

## C. Acceptance criteria (testable)

1. Clicking an AI citation opens the viewer at the correct page with the snippet highlighted.
2. Document bytes are only reachable via a short-lived presigned URL; a leaked URL expires.
3. A low-confidence page is visibly flagged in the viewer.
4. When the worker finishes a document, the uploader's browser updates **without a manual refresh** (SSE → query invalidation).
5. An SSE stream for user A never receives user B's / another tenant's events.
6. Killing and restoring the connection resumes via `Last-Event-ID` without duplicate/missed UI state (refetch reconciles).

## D. Open questions

- Worker→api event bridge: Postgres `LISTEN/NOTIFY` vs a small Redis pub/sub — decide in Slice 1 (recommend `LISTEN/NOTIFY` to avoid new infra).
- DOCX/UDF rendering: generate a PDF rendition at ingest (SPEC-005) vs render text-with-page-markers — pick per fidelity need.
- Whether `document.viewed` is always audited or only for sensitive matters (KVKK access-log scope).
