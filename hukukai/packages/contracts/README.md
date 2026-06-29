# packages/contracts

The single source of truth for every shape crossing a process boundary. **Architecture: Layer 3** (`docs/architecture/system-architecture.md`, D11).

## Role

Typed RPC contracts shared by `web` ↔ `api` (and an OpenAPI surface for `native-helper` and external consumers). Both ends import these types, so the boundary cannot drift. Defines requests, responses, and the native-helper capability vocabulary.

## Decisions that bind this package

- **Contract-first** (D11): add a method/shape here *before* implementing it. A **contract-parity test** asserts the API handlers match these definitions (mirrors the dispatcher discipline from the prior design).
- Money fields use **minor-units / `Money`**, never `number` (ADR-007).
- Native-helper capabilities (`uyap.portalAssist`, `uyap.documentSend`, `uets.ingest`, `signature.handoff`, …) are declared here and negotiated at bridge pairing (ADR-003). This union must stay parity-tested against SPEC-003.

## Current state

Scaffold: `DashboardResponse` + `mockDashboard` seed and a contract test. Real method contracts (matters, documents, AI, UYAP jobs) and capability parity tests come with their slices.

## Next

Define the dava-core RPC methods (Slice 1) and the job/event contracts (Slice 1+), keeping the parity test green.
