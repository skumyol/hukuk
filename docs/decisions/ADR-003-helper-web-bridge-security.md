# ADR-003: Native Helper ↔ Web Bridge Security

**Status:** Accepted (baseline). Implements `system-architecture.md` D14 / Layer 5.
**Related:** ADR-001 (web-first + helper), ADR-002 (UYAP portal-assist boundaries).

## Context

The web app must trigger local actions that only a program on the user's machine can do: drive the user's UYAP portal session, hand off to e-İmza/mobil imza, pick and hash local files, run local OCR, and (optionally) run a local AI model on unmasked data. A browser cannot do these directly.

This forces a **browser ↔ local process** channel. That channel is a security-critical surface: a local listener that the browser can reach is, by default, also reachable by **any website the user visits** and by other local processes. Get this wrong and we hand strangers a remote into a lawyer's UYAP session. This ADR defines the channel and its guards.

## Decision

1. **Transport: loopback only.** The helper listens on `127.0.0.1` (a random high port, advertised via a local discovery file in the user profile, or a fixed port range probed by the web app). It never binds to `0.0.0.0` and is never reachable off-host. Prefer **WebSocket over loopback** for bidirectional job/event streaming; HTTP for simple request/response.

2. **Pairing handshake (origin + token).**
   - The user authenticates to our API in the browser as normal.
   - The web app requests a **short-lived, single-use pairing token** from our API (bound to `tenant_id` + `user_id` + helper instance).
   - The web app presents this token to the helper over loopback **together with its Origin**.
   - The helper validates: (a) Origin is on the **allowlist** (our known web app origins), (b) the token verifies against our API (or against a public key the helper trusts), (c) the token is unexpired and unused.
   - On success the helper issues a **session key** for subsequent calls; the pairing token is burned.

3. **Per-session, per-command authorization.** Every command carries the session key. The helper enforces **capability scopes** (`uyap.portalAssist`, `signature.handoff`, `localFiles.pickAndHash`, `ocr.localExtract`, `ai.localDrafting`) negotiated at pairing. A command outside the negotiated capabilities is rejected.

4. **CSRF/DNS-rebinding defense.** The helper validates the `Origin`/`Host` headers on every request (not just at pairing), rejects requests whose `Host` is not a literal loopback address (defeats DNS-rebinding), and requires the session key in a custom header (not a cookie), so a malicious page cannot ride ambient credentials.

5. **User confirmation for UYAP-affecting actions.** Per ADR-002, any command that changes UYAP state (submit, send document, mass query) is surfaced as an **`awaiting_user` job** and requires an explicit in-helper or in-app confirmation **on the local machine** before it runs. Read-only assists may run under the session scope without per-action prompts, but are still audited.

6. **Capability + version negotiation.** At pairing, helper and web app exchange versions and supported capabilities. Incompatible versions degrade gracefully (the web app disables features the installed helper can't serve and prompts to update).

7. **No credential storage.** The helper never stores UYAP credentials. It operates within the user's already-authenticated UYAP browser/e-İmza session. Any artifacts (downloaded files, receipts) are uploaded to the API and then removed locally per retention policy.

8. **Auditing.** Pairing events, capability grants, every command, every confirmation, and every failure are written to the API `audit_event` stream with `tenant_id`, `user_id`, helper version, and command kind. The local helper also keeps a tamper-evident local log for offline diagnosis.

## Rationale

Loopback + origin-allowlist + single-use token + per-request Host validation is the standard, defensible pattern for browser-to-local-agent channels (used by password managers, dev tools, and e-signature middleware). It neutralizes the three real threats: **other websites** (blocked by Origin allowlist + token), **DNS rebinding** (blocked by Host/loopback literal check + custom-header requirement), and **other local users/processes** (mitigated by single-use tokens bound to our API and short session lifetimes). User confirmation on UYAP-affecting actions keeps us inside ADR-002's legal posture.

## Alternatives considered

- **Browser extension instead of a native helper** — rejected as the *sole* mechanism: cannot access e-İmza hardware, local files, or run local models. May still ship as a *complementary* form factor for in-page UYAP assist.
- **Custom URL scheme / deep links (`hukukai://`)** — rejected as primary: fire-and-forget, weak for streaming job status and bidirectional confirmation; usable only as a launch trigger.
- **Cloud-driven headless automation with stored credentials** — rejected (ADR-002): legal and security non-starter.
- **mTLS between browser and helper** — rejected for MVP: provisioning client certs into the browser is heavy; origin+token+Host validation is sufficient and far simpler. Revisit if threat model demands.

## Consequences

- The helper has its **own signed release + auto-update channel**; web app and helper must interoperate across versions (capability negotiation makes this manageable).
- The pairing-token endpoint becomes a security-sensitive API surface (rate-limited, audited, single-use).
- UYAP fragility (UI changes, captcha, timeouts) is handled by the **job retry/replay** model, not the bridge; the bridge only needs to be secure and reliable, not smart about UYAP.
- A local listener triggers OS firewall/AV prompts on install — onboarding UX must account for this.

## Open questions

- Port discovery: fixed range probe vs. profile discovery file — decide during helper spike.
- Whether read-only UYAP assists need any per-action confirmation, or session-scope consent suffices (legal review).
- Local tamper-evident log format and rotation.
