# apps/web

Primary user interface — the web ERP. **Architecture: Layer 9** (`docs/architecture/system-architecture.md`, D19).

## Role

Next.js (App Router) web app, served behind authenticated SSR. This is where lawyers and staff live: dosya lists, hearings, deadlines, documents, AI workspace, reports. The browser is a **view + command surface** — it never owns canonical data (that's the API, ADR-001).

## Decisions that bind this app

- **RSC for data-heavy views** + TanStack Query against typed contracts (D19).
- All data comes from `@hukukai/contracts` types; no ad-hoc fetch shapes.
- Native-helper interactions (UYAP, e-imza, local files) go through the **loopback bridge** client-side, secured by origin+token handshake (ADR-003). The web app fetches the pairing token from the API, never talks to UYAP itself.
- Turkish-first UI; dense-table ergonomics; accessibility.

## Current state

Scaffold: a dashboard page reading `mockDashboard` from `@hukukai/contracts`, plus `app/screen-map.ts` mapping the avukat dashboard routes to SPEC-018. No auth, no live API, no tenant boundary, and no production data path yet.

## Next (per roadmap Slice 0–1)

Auth integration (self-hosted OIDC), real API wiring, dava-core screens (Matter/Hearing/Deadline), and design-system adoption from `@hukukai/ui`.

## UI sources of truth

- Root `DESIGN.md` defines the visual language and component principles.
- `docs/product/avukat-dashboard-ui-plan.md` defines the product-level screen plan.
- `docs/specs/018-avukat-dashboard-ui.md` defines buildable route contracts, states, and acceptance criteria.
