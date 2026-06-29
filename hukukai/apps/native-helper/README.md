# apps/native-helper

Local companion for things a browser cannot do. **Architecture: Layer 5** (`docs/architecture/system-architecture.md`, D14) — governed by **ADR-002** (UYAP boundaries) and **ADR-003** (bridge security).

## Role

A native/Electron process on the user's machine that performs local, OS-level, and UYAP-adjacent tasks **under the user's own session**. It is a *companion*, never required for every workflow, and never owns canonical data (ADR-001).

## Responsibilities (capabilities)

- `uyap.portalAssist` — UYAP portal-assist jobs in the user's authenticated session.
- `uyap.documentSend` — prepared document-send flow; always user-confirmed.
- `uets.ingest` — UETS/e-Tebligat scan/fetch; creates `needs_review` suggestions.
- `signature.handoff` — e-İmza / mobil imza handoff.
- `localFiles.pickAndHash` — local file selection + hashing.
- `ocr.localExtract` — local OCR when needed.
- `ai.localDrafting` — optional local-model inference for unmasked sensitive drafting (ADR-005).

## Hard boundaries (non-negotiable)

- **No UYAP credential storage**; no background/unsupported automation (ADR-002).
- **Every UYAP-affecting action is user-confirmed and audited.**
- The browser↔helper channel is **loopback only**, secured by an **origin allowlist + single-use pairing token + per-request Host validation** (ADR-003). Without this, any website could drive the helper.
- Capability + version negotiation at pairing; incompatible versions degrade gracefully.

## Current state

Scaffold: prints `{ service, status, capabilities }`. No bridge server, no UYAP logic yet. The current static `status:"ready"` output is not production readiness; SPEC-003 requires a real pairing/Origin/sessionKey self-check before any helper build may report ready.

## Next (per roadmap Slice 5)

Implement the secure loopback bridge (ADR-003), capability negotiation, the user-confirmed job runner, and signed auto-update.
