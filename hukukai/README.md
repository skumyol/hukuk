# HukukAI

Web-first Turkish legal practice ERP with verified AI workflows and a native helper for local/UYAP-adjacent operations.

## Repo Map

```text
apps/web            Primary Next.js web app
apps/api            API/service skeleton and future system of record
apps/native-helper  Electron/local companion for UYAP portal-assist and local tasks
packages/domain     Shared domain entity types
packages/contracts  Shared API/RPC contracts
packages/ui         Design tokens and UI primitives
packages/config     Shared TypeScript configuration
```

## Architecture & Decisions

The canonical technical architecture lives at the repo root, not in this scaffold:

- **Architecture baseline:** [`../docs/architecture/system-architecture.md`](../docs/architecture/system-architecture.md) — every layer decided (D1–D22).
- **ADRs:** [`../docs/decisions/`](../docs/decisions/) — ADR-001…007.
- **Doc index:** [`../docs/00-index.md`](../docs/00-index.md).

This scaffold implements those decisions; when in doubt, the architecture doc is the source of truth.

## Strategy

The product targets high-volume Turkish law offices. It must cover practice ERP basics and enforcement workflows while using AI as a workflow accelerator, not as a generic chatbot.

Native helper responsibilities are intentionally narrow: local files, e-signature handoff, UYAP portal-assist under the user's own session, OCR, and optional local model inference.

## Commands

```bash
bun install
bun run typecheck
bun run test
bun run dev:web
bun run dev:api
bun run dev:helper
```

The scaffold is intentionally light. Most services return mock/in-memory data until the contracts stabilize.
