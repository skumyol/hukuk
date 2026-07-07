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
- UYAP fixture browser harness exists at `apps/uyap-extension/src/fixture-browser-harness.test.ts` and is exposed as `bun run test:uyap-browser`. It runs real Chromium fixture checks when Playwright is installed and skips cleanly otherwise.
- CI installs Playwright Chromium and runs the UYAP browser fixture harness after unit tests.
- UYAP sync review approval applies conservative matter-linked court-file, party, and hearing fields only. It preserves UYAP hearing times where present, normalizes Turkish date values, avoids duplicate hearing inserts, and leaves all changes pending lawyer/user review before application.

## UYAP Portal Extension (hybrid architecture)

The real UYAP portal automation uses a **browser extension + native helper** hybrid:

- **Browser extension** (`apps/uyap-extension/`) runs content scripts on `avukat.uyap.gov.tr` in the lawyer's already-authenticated session. It extracts structured page snapshots (not raw HTML/cookies) and sends them to the helper via Chrome Native Messaging.
- **Native helper** receives snapshots via stdio-based native messaging host, processes them through `ExtensionPortalAutomation` (implements `PortalAutomation` interface), and handles e-İmza, local files, OCR, and artifact promotion.

### Extension mode

Set `HUKUKAI_HELPER_PORTAL_MODE=extension` to enable extension-based automation. The helper starts a native messaging host that communicates with the Chrome extension via `com.hukukai.helper` native messaging host name.

### Security constraints (ADR-002, ADR-003)

- Host permissions only for `https://avukat.uyap.gov.tr/*` — no `<all_urls>`
- No credential storage — extension operates in lawyer's real session
- No cookie/token/localStorage access by extension
- Every UYAP-affecting action is user-confirmed and audited
- Native messaging restricted to HukukAI extension ID
- Structured snapshots only — no raw HTML sent to helper

## Signed release pipeline

### Release packaging (`scripts/release-helper.sh`)

The release script builds platform-specific binaries via Bun cross-compilation, computes SHA-256 hashes, signs the update manifest with an Ed25519 private key, and optionally code-signs the binary:

```bash
./scripts/release-helper.sh \
  --version 0.4.0 --channel stable \
  --min-web-version 0.3.0 \
  --signing-key ./keys/ed25519-private.pem \
  --platforms darwin-arm64,darwin-x64,win32-x64,linux-x64 \
  --output-dir ./dist/releases \
  [--macos-notarize] \
  [--windows-authenticode-cert ./certs/authenticode.pfx \
   --windows-authenticode-password "$PFX_PASSWORD"]
```

- **macOS notarization**: requires `APPLE_API_KEY_ID`, `APPLE_API_ISSUER_ID`, `APPLE_API_KEY_PATH` env vars; uses `codesign` + `xcrun notarytool` + `xcrun stapler`.
- **Windows Authenticode**: requires `osslsigncode` (`brew install osslsigncode`); signs with PFX certificate + timestamping.
- **Manifest signing**: uses `openssl pkeyutl -sign` with Ed25519 key; canonical JSON payload matches the verifier in `manifest.ts`.

### Auto-update checker (`src/updates/checker.ts`)

The helper periodically fetches a signed manifest from a configured URL, verifies the Ed25519 signature, checks version/channel/platform compatibility, downloads the artifact, verifies SHA-256, and stages the update for apply:

- `fetchManifest(url)` — fetches and validates manifest schema version.
- `checkAndStageUpdate(config)` — full check → verify → stage cycle; graceful failure on network errors.
- `startUpdatePoller(options)` — interval-based poller with abort signal support.
- Config via env vars: `HUKUKAI_HELPER_UPDATE_MANIFEST_URL`, `HUKUKAI_HELPER_UPDATE_PUBLIC_KEY_PATH`, `HUKUKAI_HELPER_UPDATE_CHANNEL`, `HUKUKAI_HELPER_UPDATE_PLATFORM`, `HUKUKAI_HELPER_UPDATE_DIR`.
- Audit events: `update.check_failed`, `update.check_no_update` (in addition to existing `update.staged`, `update.failed`).
