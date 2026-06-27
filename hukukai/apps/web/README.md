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

Scaffold: a dashboard page reading `mockDashboard` from `@hukukai/contracts`. No auth, no live API yet.

## Next (per roadmap Slice 0–1)

Auth integration (self-hosted OIDC), real API wiring, dava-core screens (Matter/Hearing/Deadline), design-system adoption from `@hukukai/ui`.
