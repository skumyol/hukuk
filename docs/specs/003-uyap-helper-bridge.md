# SPEC-003: UYAP Helper Bridge Protocol

**Status:** draft
**Implements:** ADR-002 (UYAP portal-assist boundaries), ADR-003 (bridge security), `system-architecture.md` D14 / Layer 5
**Depends on:** SPEC-001 (`job`, `uyap_artifact`), SPEC-002 (server job endpoints)

## 1. Purpose

Defines the protocol between the **web app (browser)** and the **native helper** on the user's machine: discovery, the secure pairing handshake, the command/event message format, the user-confirmation flow, artifact return, and versioning. This is the riskiest surface in the system; the security rules here are mandatory.

## 2. Scope

- **In scope:** loopback transport, discovery, pairing (origin + single-use token), session, message envelope, command set, job correlation with the server, confirmation, failure/retry handshake, versioning, security checks.
- **Out of scope:** the actual UYAP page automation logic (helper-internal), e-İmza driver specifics, the server-side job lifecycle (SPEC-002 / SPEC-001 `job`).

## 3. Roles & trust

- **API (server):** issues pairing tokens, owns canonical `job` rows, receives artifacts. Trusted.
- **Web app (browser tab):** authenticated to the API; orchestrates UI; **cannot be trusted by the helper on its own** — must prove a server-issued token + allowed origin.
- **Native helper (localhost):** acts in the user's UYAP session; exposes a loopback endpoint; **trusts only** validated origin+token. Never stores UYAP credentials (ADR-002).

## 4. Transport & discovery

- Helper binds **`127.0.0.1` only** (never `0.0.0.0`), on a port discovered by: (a) a profile **discovery file** `~/.hukukai/helper.json` `{ port, pid, version }`, or (b) probing a fixed range `51900–51999`. TLS not required on loopback; security comes from §5–§6.
- Primary channel: **WebSocket** (`ws://127.0.0.1:<port>/bridge`) for bidirectional command/event/job-status streaming. A minimal HTTP `GET /bridge/info` returns `{ version, capabilities, status }` for discovery/health.

## 5. Pairing handshake (mandatory — ADR-003)

```
1. Web app → API:   POST /helper/pairing-token   (authenticated)
   API → Web app:   { token, expiresInSec: 60 }   // single-use, bound to tenant+user+nonce
2. Web app → Helper (WS connect): headers include Origin: https://app.hukukai...
   Web app → Helper: { type:'pair', token, webAppVersion }
3. Helper validates:
     a. Origin ∈ ALLOWLIST (compiled-in known web origins)
     b. Host header is a literal loopback (127.0.0.1) — rejects DNS-rebinding
     c. token verified with API (POST /helper/pairing-verify) → { tenantId, userId, valid:true }
     d. token unexpired & unused
   Helper → Web app: { type:'paired', sessionKey, capabilities, helperVersion }   // token burned
4. All later messages carry sessionKey in a custom field (never a cookie).
```

Validation failure ⇒ `{ type:'error', code:'PAIR_REJECTED', reason }` and the socket closes.

## 6. Per-message security (every frame, not just pairing)

- Validate `Origin` and loopback `Host` on **every** request.
- Require `sessionKey` (custom field/header) — defeats ambient-credential/CSRF abuse.
- Reject any command outside the **capabilities negotiated at pairing**.
- Rate-limit commands; cap concurrent jobs per session.
- All commands and confirmations are mirrored to the API as `audit_event`s (SPEC-001 §6.9).

## 7. Message envelope

```ts
// Web app → Helper (command)
type Command = {
  type: 'command';
  sessionKey: string;
  id: string;            // client correlation id
  jobId?: UUID;          // server job this maps to (if any)
  name: CommandName;     // see §8
  params: object;
};
// Helper → Web app (responses/events)
type Event =
  | { type:'ack';      id:string; jobId?:UUID }
  | { type:'progress'; id:string; jobId?:UUID; pct?:number; message?:string }
  | { type:'needs_confirmation'; id:string; jobId:UUID; summary:string; cost?:object }
  | { type:'result';   id:string; jobId?:UUID; artifacts?: ArtifactRef[]; data?:object }
  | { type:'error';    id:string; jobId?:UUID; code:string; reason:string; retryable:boolean };
```

## 8. Capabilities & command set

Capabilities (negotiated at pairing) gate commands:

| Capability | Commands |
|------------|----------|
| `uyap.portalAssist` | `uyap.openSession`, `uyap.queryFile`, `uyap.listSafahat`, `uyap.downloadDocument` |
| `uyap.documentSend` | `uyap.prepareSend`, `uyap.confirmSend` *(UYAP-affecting — §9)* |
| `uets.ingest` | `uets.scanInbox`, `uets.fetchTebligat` |
| `signature.handoff` | `sign.eimza`, `sign.mobil` |
| `localFiles.pickAndHash` | `files.pick`, `files.hash` |
| `ocr.localExtract` | `ocr.extract` |
| `ai.localDrafting` | `ai.localDraft` |

Read-only assists (query/list/download/scan) run under session scope. **State-changing UYAP commands require §9.**

## 9. User-confirmation flow (ADR-002 invariant)

For any **UYAP-affecting** command (`uyap.confirmSend`, mass submissions, anything that writes to UYAP):
```
Helper → Web app: { type:'needs_confirmation', jobId, summary, cost }
Web app shows an explicit confirm dialog ON THE LOCAL MACHINE.
User confirms → Web app → API: job.confirm(jobId)   // server records confirmed_by_user_id
API → Web app: { confirmed:true }
Web app → Helper: { type:'command', name:'<...>.confirm', jobId, params:{confirmationProof} }
Helper proceeds only after confirmation is present.
```
The server `job` row cannot move to `running` for a `requires_user_confirmation` job without `confirmed_by_user_id` (SPEC-001 §6.8). The helper independently refuses to act without the confirmation proof.

## 10. Job correlation & artifacts

- Long actions map to a server `job` (kind `uyap_*`/`uets_*`). The web app creates the job via the API, passes `jobId` to the helper, and the helper reports `progress`/`result` referencing it.
- Returned files (`downloadDocument`, `fetchTebligat`) are uploaded by the helper to the API (presigned, SPEC-005) and recorded as `uyap_artifact` (and promoted to `document` when relevant).
- **UETS ingestion** creates `deadline`/`document` rows as `source='uets'`, `confirmation='needs_review'` (never auto-confirmed).

## 11. Failure, retry, versioning

- Errors carry `retryable`. Retries are driven by the **server job** (attempts/backoff), not blind helper loops.
- UYAP fragility (UI change, captcha, session timeout) ⇒ `error code:'UYAP_SESSION'|'UYAP_CHALLENGE'|'UYAP_LAYOUT'`; the job goes `failed` with the reason and is replayable.
- **Version negotiation:** at pairing both sides exchange versions; if the web app requests a capability the helper version lacks, the feature is disabled in the UI with an "update helper" prompt. Helper ships a **signed auto-update** channel.

## 12. Validation rules & invariants

1. Helper binds loopback only; rejects non-loopback `Host`.
2. No command runs without a valid paired `sessionKey`.
3. No UYAP-affecting action without a server-recorded user confirmation **and** local confirmation proof.
4. No UYAP credentials are ever stored by the helper or sent to the API.
5. Every command + confirmation + failure produces an `audit_event`.
6. UETS/UYAP-sourced deadlines/documents are always `needs_review`.

## 13. Acceptance criteria (testable)

1. A WS connection from a non-allowlisted `Origin` is rejected at pairing.
2. A request with a non-loopback `Host` header is rejected (DNS-rebinding test).
3. A pairing token works once; a replay is rejected.
4. A `uyap.confirmSend` without a confirmed server job is refused by the helper.
5. A downloaded UYAP file appears as a `uyap_artifact` and (if promoted) a `document`, with an `audit_event`.
6. A UETS-ingested tebligat creates a `needs_review` deadline.
7. Version mismatch disables the unsupported capability rather than erroring hard.

## 14. Open questions

- Port discovery: fixed-range probe vs. discovery file — decide in the helper spike.
- Whether read-only assists need any per-action confirmation or session consent suffices (legal review, ADR-002).
- Exact e-İmza/mobil-imza driver integration (OS-specific) — separate sub-spec when built.
- Local tamper-evident helper log format.
