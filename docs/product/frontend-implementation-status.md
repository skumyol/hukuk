# Frontend Implementation Status

**Status:** backend-agnostic frontend scaffold implemented.  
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

## Not Wired Yet

- Auth/session resolution and tenant-scoped data loading.
- API/RPC calls for dashboard, matters, deadlines, hearings, documents, UYAP jobs, AI runs, reports, and settings.
- Real permissions, role filtering, mutations, optimistic updates, and audit writes.
- PDF.js document rendering and exact citation navigation.
- Native helper loopback connection and live UYAP job execution.

## Backend Handoff Notes

Bind each screen through an adapter that returns `AsyncScreen<T>` from `frontend-contracts.ts`. Keep UI state rendering independent from transport details. Backend responses must preserve source, confirmation, confidence, audit, and permission fields so the UI can keep UYAP/UETS/AI-suggested facts visually distinct from lawyer-confirmed facts.
