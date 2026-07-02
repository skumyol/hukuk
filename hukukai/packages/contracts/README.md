# packages/contracts

The single source of truth for every shape crossing a process boundary. **Architecture: Layer 3** (`docs/architecture/system-architecture.md`, D11).

## Role

Typed RPC contracts shared by `web` ↔ `api` (and an OpenAPI surface for `native-helper` and external consumers). Both ends import these types, so the boundary cannot drift. Defines requests, responses, and the native-helper capability vocabulary.

## Decisions that bind this package

- **Contract-first** (D11): add a method/shape here *before* implementing it. A **contract-parity test** asserts the API handlers match these definitions (mirrors the dispatcher discipline from the prior design).
- Money fields use **minor-units / `Money`**, never `number` (ADR-007).
- Native-helper capabilities (`uyap.portalAssist`, `uyap.documentSend`, `uets.ingest`, `signature.handoff`, …) are declared here and negotiated at bridge pairing (ADR-003). This union must stay parity-tested against SPEC-003.

## Current state

Active: `DashboardResponse` + `mockDashboard` seed, spec-to-code map, Zod request schemas for all dava-core + finance + notification + calendar + auth methods, route registry mapping every method to its schema/permission/HTTP method, and a contract-parity test that asserts API routes match the registry.

## Next

Add response schemas (Zod) for full round-trip validation, and extend the parity test to verify response shapes.
