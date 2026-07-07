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

Implemented helper bridge:

- Loopback HTTP/WebSocket bridge binds to `127.0.0.1`.
- Origin allowlist, Host validation, single-use pairing token flow, session-key enforcement, command rate limiting, and concurrent-job caps are implemented.
- Implemented command families advertised by the helper: `uyap.portalAssist`, `uyap.documentSend`, and `uets.ingest`.
- UYAP-affecting send flow is split into `uyap.prepareSend` and `uyap.confirmSend`; `prepareSend` only requests confirmation and never reports a completed send.
- Portal automation is behind an adapter boundary. Default mode is `stub`; `HUKUKAI_HELPER_PORTAL_MODE=manual` can open the UYAP Avukat Portal for user-driven login, but scraping/submission automation remains disabled until a real tested adapter is supplied.
- Signed update manifest verification exists for channel/platform/version selection, manifest signatures, and artifact SHA-256 validation.
- Update staging persists a rollback-aware state file after verifying a signed compatible manifest and artifact hash.
- The update apply runner accepts explicit executable+args install, health-check, and rollback commands. It refuses to mark a version applied unless install succeeds, runs a post-update health check, and rolls back automatically when configured.
- Platform update command resolution supports explicit config or env vars such as `HUKUKAI_HELPER_UPDATE_DARWIN_ARM64_INSTALL_EXECUTABLE`, `HUKUKAI_HELPER_UPDATE_DARWIN_ARM64_INSTALL_ARGS`, `HUKUKAI_HELPER_UPDATE_HEALTH_EXECUTABLE`, and `HUKUKAI_HELPER_UPDATE_DARWIN_ARM64_ROLLBACK_EXECUTABLE`. Args are newline-delimited to avoid shell parsing.
- Service-control commands are resolved separately via env vars such as `HUKUKAI_HELPER_SERVICE_INSTALL_AUTOSTART_EXECUTABLE`, `HUKUKAI_HELPER_SERVICE_RESTART_EXECUTABLE`, and `HUKUKAI_HELPER_SERVICE_STOP_EXECUTABLE`. The update runner can invoke `restart` after a healthy apply; restart failure leaves the update in `rollback_required`.
- Local tamper-evident helper logs are available as hash-chained JSONL when `HUKUKAI_HELPER_AUDIT_LOG_PATH` or `HUKUKAI_HELPER_LOG_DIR` is configured. Bridge command/event records and update state transitions redact session keys, tokens, and confirmation proofs.

## Next (per roadmap Slice 5)

Remaining Slice 5B work:

- Real UYAP portal automation adapter for query/safahat/download/send under the user's own session.
- Installer packaging, OS code signing/notarization, and platform-specific service command implementations around the configured update/apply/autostart hooks.
