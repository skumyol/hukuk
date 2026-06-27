# HukukAI Scaffold Plan

This folder is the active implementation scaffold for the v3 web-first product.

## Product Direction

HukukAI is a Turkey-hosted legal practice ERP and AI workspace for Turkish law offices. The web app is primary. The native helper is a companion for UYAP portal-assist, e-signature handoff, local files, OCR, and optional local AI.

## Active Packages

| Path | Role |
| --- | --- |
| `apps/web` | Next.js ERP interface |
| `apps/api` | Tenant-aware API/service skeleton |
| `apps/native-helper` | Electron/local companion skeleton |
| `packages/domain` | Shared domain model vocabulary |
| `packages/contracts` | API/RPC contracts |
| `packages/ui` | Shared design tokens and UI primitives |
| `packages/config` | Shared TypeScript/config presets |

## Non-Goals For This Scaffold

- Desktop app as the primary product.
- Local SQLite as canonical data storage.
- UYAP credential storage or unsupported background automation.
- Generic AI chat without source verification.

## Implementation Order

1. Contracts and domain types.
2. API in-memory service skeleton.
3. Web dashboard wired to mock data.
4. Native helper health/RPC stub.
5. Tests for tenant isolation, contracts, and helper handshake.
6. Replace in-memory API with persistent storage.
