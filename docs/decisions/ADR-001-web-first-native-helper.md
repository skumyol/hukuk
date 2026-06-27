# ADR-001: Web-First Product With Native Helper

## Decision

HukukAI is a web-first, EU-hosted (Hetzner VPS for MVP), KVKK-aligned SaaS ERP. The native app is a helper for local and UYAP-adjacent tasks. See ADR-006 for data residency and the planned cloud migration.

## Rationale

The target customer needs team access, reporting, enforcement throughput, package limits, and operational visibility. Those are better served by a cloud system of record. A helper is still needed for local files, signing, UYAP portal-assist, OCR, and optional local AI.

## Consequences

- API/database layer owns canonical state.
- Native helper cannot be required for every workflow.
- Offline-first desktop storage is no longer the primary architecture.
