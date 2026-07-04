# Frontend Implementation Status

**Status:** backend-agnostic frontend scaffold implemented. The system runs in **Mode 1** (dev/non-compliant) — stub providers, no PII masking, no enforcement gates (ADR-005 §"Phased compliance"). Frontend screens render Mode 2 target states (verification badges, data posture notices, OCR confidence) but these are not yet backed by real compliance enforcement.  
**Applies to:** `hukukai/apps/web`, `docs/specs/018-avukat-dashboard-ui.md`, `docs/product/avukat-dashboard-ui-plan.md`.

## Implemented Without Backend Wiring

- Authenticated app shell with left navigation, top bar, tenant context, global search, helper status, notifications, and user menu.
- Operasyon Paneli at `/` with metrics, legal-risk work queue, upcoming deadlines, hearings, UYAP jobs, and AI control states.
- Main route shells for `/davalar`, `/sureler`, `/durusmalar`, `/belgeler`, `/uyap-isleri`, `/ai`, `/raporlar`, and `/ayarlar`.
- Matter workspace route at `/davalar/[matterId]` plus tab scaffolds for `belgeler`, `sureler`, `durusmalar`, `gorevler`, `notlar`, `finans`, and `ai`.
- Backend state surfaces for loading, empty, permission denied, API unavailable, helper unavailable, partial data, needs review, and retryable failure.
- UYAP confirmation review panel showing action, affected matter, write effect, actor/audit consequence, and explicit confirmation CTA.
- Document viewer shell with list, viewer area, metadata, OCR confidence, citation chips, and low-confidence state.
- AI answer shell with verification badge, citations, low-confidence chip, data posture notice, and refusal state for zero-citation answers.
- Backend-neutral TypeScript contracts in `hukukai/apps/web/app/frontend-contracts.ts`.
- Contract-first RPC types in `packages/contracts` — Zod request schemas for all 30+ methods, route registry mapping method→schema+permission+HTTP method, dispatcher-level Zod pre-validation, and contract-parity test asserting API routes match the registry (D11, SPEC-002 §9).

## Not Wired Yet

- Full Ory browser-flow integration is not done. A minimal `/login` page exchanges a Kratos session token for API JWT cookies, and middleware protects app routes unless `ENABLE_MOCK_DATA=true` or `HUKUKAI_DEV_ACCESS_TOKEN` is configured.
- Dashboard `dashboard.summary` is wired through a server-side adapter; `/davalar`, `/sureler`, and `/durusmalar` consume their core list/create-or-add APIs. The matter workspace (`/davalar/[matterId]`) is now wired to live API data with tabs for Özet, Süreler, Duruşmalar, Taraflar, Mahkeme Dosyaları, Görevler, Notlar, and Finans — each with list + add/create forms and `AsyncScreen` state handling. Update/remove lifecycle endpoints exist for all core entities (soft-delete with legal-hold guard). Notes API (`note.add`, `note.list`) is implemented. Fee/Expense ledger (bigint kuruş, append-only entries, derived balance) is implemented with `ledger.account.create`, `ledger.entry.add`, `ledger.entry.list`, and `ledger.balance` endpoints. Notifications + calendar (SPEC-009) are implemented: in-app notification list/mark-read, per-user preferences (in-app/email/SMS/digest), calendar token create/revoke, iCal feed endpoint (`/calendar/{token}.ics`), and a `/bildirimler` page with notification list, preference forms, and calendar subscribe button. The app shell notification badge is wired to live unread count.
- Full real permissions, role filtering, optimistic updates, and audit visibility. Most screens now exercise authenticated mutations, but documents, UYAP jobs, AI runs, reports, and settings still render scaffold state.
- PDF.js document rendering and exact citation navigation.
- Native helper loopback connection and live UYAP job execution.

## Backend Handoff Notes

Bind each screen through an adapter that returns `AsyncScreen<T>` from `frontend-contracts.ts`. Keep UI state rendering independent from transport details. Backend responses must preserve source, confirmation, confidence, audit, and permission fields so the UI can keep UYAP/UETS/AI-suggested facts visually distinct from lawyer-confirmed facts.
