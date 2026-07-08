# HukukAI — Threat Model

> Sources: system-architecture.md D1–D33, ADR-002/003/004/005/006/010, SPEC-003/006/007/017
> Audience: engineering, security review, compliance sign-off
> Scope: MVP on a single Hetzner VPS. Residual risks that change materially at cloud migration are noted.

---

## Trust Boundaries (ASCII)

```
Internet ──── TLS ──── Caddy (reverse proxy, port 80/443)
                           │
                     ┌─────┴──────────────────────┐
                     │  API (modular monolith)     │
                     │  Worker (job queue consumer) │
                     └────────────┬───────────────┘
                                  │
                  ┌───────────────┼───────────────┐
                  │               │               │
           PostgreSQL         MinIO/S3        Ory Kratos
           (RLS + pgvector)   (object store)  (identity)

Browser (Next.js) ──── typed RPC ──── API
       │
  loopback bridge (127.0.0.1, port negotiated)
       │
  Native Helper (on user's machine)
       │
  UYAP Portal (user's own e-İmza session)
       │
  e-İmza token (PKCS#11 on user's hardware)

API → PII masking gateway → EU-hosted LLM API (private, masked data)
API → Yargı MCP / mevzuat.gov.tr (public legal data — no masking needed)
```

**Not exposed to the public internet:** PostgreSQL, PgBouncer, MinIO, internal service ports.

---

## 1. Authentication & Session

**Threats:**
- Credential stuffing / brute-force login
- Session fixation
- JWT forgery (weak signing key)
- Refresh token theft and replay
- Account takeover via weak recovery flow

**Controls (SPEC-006, D8/D23):**
- Ory Kratos owns credentials, MFA, and recovery — no hand-rolled auth primitives
- Short-lived JWTs (minutes) signed by a rotating key held in SOPS/Docker secrets (D10)
- Refresh tokens stored as SHA-256 hashes only (`refresh_token.token_hash`) — plaintext never written to DB
- Refresh token replay prevention: each token is single-use; `revoked_at` set on use; `session_id` ties to Kratos session (revoking Kratos session invalidates the whole chain)
- TLS everywhere (Caddy auto-cert); tokens never in URL params

**Residual risks:**
- MFA is available in Kratos and enforced at the application level for UYAP job confirmation — `confirmJobAction` checks `mfa_verified` in JWT claims and rejects UYAP job kinds (`uyap_portal_assist`, `uyap_document_send`, `uyap_query`, `uets_ingest`) when MFA was not completed. JWT includes `mfa_verified` claim derived from Kratos session `authentication_methods`.
- e-Devlet / e-İmza federation is deferred; when it ships, tokens from the federated IdP must be validated for issuer, audience, and claim structure — federated trust is additive attack surface.
- Kratos is self-managed on the VPS; its own CVEs require timely patching.

**Test gates:** Auth module tests (SPEC-006 §8); token-replay negative test; refresh-chain revocation test.

---

## 2. API Tier — Authorization & Privilege Escalation

**Threats:**
- Horizontal escalation: avukat A accesses matter data for avukat B within the same tenant
- Vertical escalation: kâtip performs avukat-only actions (e.g., `uyap_job:confirm`)
- Role claim omission: a JWT minted without `roles` lets all permission checks fall through to a permissive default
- Broken object-level authorization: guessing a UUID and fetching a resource without the tenant ownership check

**Controls (D9, SPEC-002, SPEC-006):**
- Two-layer enforcement: API middleware checks role + permission scope, *and* RLS filters by `tenant_id` — neither alone is sufficient, both must hold
- Every sensitive transition (`uyap_job:confirm`, `document:export`, role changes) requires an explicit permission scope and writes an `audit_event` in the same transaction
- Resource IDs are UUIDs (non-enumerable); combined with RLS, guessing a foreign tenant's ID yields 0 rows, not a 403

**Residual risks:**
- If JWT minting emits a token with an absent or empty `roles` claim, middleware must reject the request — not silently default to an empty permission set. Add an assertion in the auth middleware.
- Fine-grain `permission_grant` deny overrides (§6.1 of SPEC-001) are not yet specified in SPEC-002; if deny-overrides are not applied server-side, a revoked permission may still be exercised. Implement and test before sensitive permissions are used in prod.

**Test gates:** Per-role-per-action unit tests; "kâtip attempts `uyap_job:confirm`" negative test; empty-roles-claim rejection test.

---

## 3. Tenant Isolation (RLS / Database)

**Threats:**
- Cross-tenant read/write (a bug omitting a tenant filter leaks another firm's case data)
- SQL injection leading to `SET LOCAL` bypass (attacker sets their own tenant context)
- Pooled connection not resetting `app.current_tenant` between requests (context bleed)
- `SECURITY DEFINER` bypass functions misused outside their intended narrow scope

**Controls (ADR-004, SPEC-001 §5, D3/D4):**
- `FORCE ROW LEVEL SECURITY` on every tenant-owned table — even the table owner is subject
- `SET LOCAL app.current_tenant` is transaction-scoped (PgBouncer transaction mode); cannot leak across transactions
- All SQL goes through Drizzle parameterized queries — no string interpolation; injection would set a parameter value, not escape into SQL syntax
- Migration lint CI gate: any new tenant-owned table without `enable+force RLS` + a policy fails CI
- `SECURITY DEFINER` functions (`resolve_app_user_by_kratos`, `resolve_refresh_token`) are owned by the superuser role, executable by the app role, narrowly scoped, and audited; no app-runtime connection uses superuser credentials

**Residual risks:**
- Raw SQL in migrations or internal tooling could bypass Drizzle parameterization — review policy: all DB writes in production paths must go through the Drizzle client or a parameterized pg driver call.
- The `SECURITY DEFINER` bypass functions are the one exception to RLS; any expansion of their scope is a high-risk change requiring explicit review.

**Test gates:** Tenant-isolation negative tests in CI (T1/T2 in launch-blockers); RLS lint; PgBouncer spike test.

---

## 4. Native Helper Bridge (highest-risk integration surface)

**Threats:**
- **DNS rebinding:** attacker page at `evil.com` resolves to `127.0.0.1` after DNS TTL; browser then sends credentialed requests to the helper loopback port treating it as same-origin
- **Origin bypass:** cross-origin page bypasses CORS to reach the helper
- **Bridge token replay:** a captured one-time token reused within its TTL window
- **Capability creep:** a web-app bug (or XSS) sends a privileged `uyap_document_send` command instead of `uyap_query`
- **Update channel hijack:** a compromised update server delivers a malicious helper binary
- **PKCS#11 abuse:** the helper is coerced into presenting an e-İmza signing dialog for attacker-controlled payload

**Controls (ADR-003, SPEC-003):**
- Origin validation: helper only accepts requests where the `Origin` header matches the pinned web app origin (e.g., `https://hukukai.app`) — `*` or unknown origins are rejected
- `Host` header validation: helper rejects any request where `Host` is not `localhost` or `127.0.0.1` — blocks DNS rebinding
- Bridge token: one-time, short-lived (< 60s), issued by the authenticated API to the authenticated browser session; helper validates it before accepting any command
- Single-use enforcement: helper tracks used tokens in memory; a replayed token is rejected even within TTL
- Capability vocabulary: the web app only sends commands from the negotiated capability set; unknown commands are rejected by the helper
- Code signing: EV Authenticode (Windows) + macOS notarization required before distribution (T6)
- PKCS#11 scope: the helper constructs and presents only UYAP-specific signing payloads; the web page cannot inject arbitrary data into the signing dialog

**Residual risks:**
- DNS-rebinding mitigation depends on correct `Host` header enforcement — this must be explicitly tested with a rebinding simulation, not just reviewed in code (T7).
- Single-use token tracking is in-memory on the helper; if the helper restarts within a token's TTL window, the replay protection resets. Keep TTL short enough that this window is not exploitable (< 30s).
- If an XSS vuln exists in the web app, the attacker controls the browser-side bridge call — mitigation: strict CSP headers, no inline scripts, thorough XSS hygiene in the Next.js app.

**Test gates:** Handshake + capability-negotiation tests (T7) ✅ implemented; DNS-rebinding rejection test ✅ (Host validation); token-replay rejection test ✅ (single-use enforcement).

---

## 5. AI / LLM Layer

**Threats:**
- **Prompt injection via document content:** attacker uploads a document containing hidden LLM instructions that steer the model to reveal data or bypass controls
- **PII extraction via masking gaps:** a crafted query exploits incomplete NER coverage to re-identify masked parties from contextual clues
- **Cross-tenant retrieval bleed:** a bug in the retrieval routing returns document chunks from another tenant's data
- **Hallucination exploitation:** a lawyer acts on a hallucinated deadline or precedent that the system surfaces without adequate uncertainty markers

**Controls (ADR-005, SPEC-004/012/017):**
- Prompt injection: retrieved chunks are strictly in the "data context" position of the prompt template; the orchestrator template itself is not user-editable
- PII masking gateway: NER + structured PII (TCKN, IBAN, phone, email, plaka) before any external call; low-confidence masking blocks the external call and routes to local-helper or refusal
- Cross-tenant retrieval: pgvector queries run under RLS — `document_chunk` rows are tenant-scoped; a retrieval bug returning zero rows is the safe-fail mode
- Citation + claim verification before delivery; below the confidence threshold the system rejects rather than guesses
- Eval harness CI gate (SPEC-017): quality regressions block merges

**Residual risks:**
- Prompt injection in uploaded documents cannot be fully prevented with prompt templating alone; defense-in-depth requires treating LLM outputs as untrusted and running them through the claim-verification layer before display.
- Masking NER quality on Turkish proper nouns (names, institutions, addresses) must be benchmarked on real (anonymized) documents before private inference ships — a gap here is a KVKK exposure, not just a quality issue. (ADR-005 sign-off.)
- If an attacker uploads a document containing injection payloads, the blast radius is limited to their own tenant (RLS scopes retrieval); cross-tenant injection via this path is not possible.

**Test gates:** Prompt-injection unit test on the orchestrator; masking coverage test with Turkish NER; AI eval harness (SPEC-017).

---

## 6. Blob Storage

**Threats:**
- Presigned URL leakage: a URL forwarded by a user or captured in a proxy log is valid until TTL
- Unauthorized access to another tenant's objects via path traversal or prefix guess
- Backup exfiltration: off-VPS backup bucket accessed by an attacker

**Controls (D6/D10, SPEC-007):**
- Per-tenant prefix (`/{tenant_id}/...`) on all object keys; the API never constructs presigned URLs for a path outside the authenticated tenant's prefix
- App-side envelope encryption with per-tenant data keys (D10) — even if the bucket is fully exfiltrated, files are ciphertext without the tenant's data key
- Presigned URL TTL: short-lived (recommended < 15 min); URLs are never logged or included in error responses
- Object storage credentials held only by the API and worker (not the web app or browser)

**Residual risks:**
- Presigned URLs are delivered to the browser; if the front-end logs them or the user forwards them, objects are accessible until TTL. Minimize TTL; do not log URL parameters.
- Per-tenant envelope keys must be rotated; if a key is compromised, all objects for that tenant are exposed (but only that tenant). Key rotation runbook must be tested before go-live.
- KVKK imha (crypto-shred): deleting a tenant requires destroying their data key — this permanently destroys all their objects' readability. Test the crypto-shred flow in a staging environment before offering it to tenants.

**Test gates:** Presigned URL TTL; encryption key rotation test; crypto-shred imha test.

---

## 7. Secrets Management

**Threats:**
- Secret committed to repo in plaintext (LLM API key, DB password, age key)
- Secret leaking in structured logs or error messages (e.g., stack trace exposes DB URL)
- Single compromised key exposes all tenants (if secrets are not per-tenant)
- CI secrets printed in pipeline logs or stored in build artifacts

**Controls (D10, SPEC-007):**
- SOPS-encrypted secrets committed to repo; only decrypted on the host at deploy time (age key held off-repo)
- Per-tenant data keys: a single tenant's key compromise is bounded to that tenant
- Structured logs contain only `tenant_id`/`request_id` — never PII, passwords, or tokens
- Docker secrets / host environment variables at runtime; no plaintext secrets in container images or Compose files
- CI: GitHub Actions secrets are masked in logs by GitHub's native masking; must not be echoed in build scripts

**Residual risks:**
- The age decryption key for SOPS is the single key that unlocks all secrets on that host. This key must be secured off-host (e.g., on a hardware token or in a managed vault); if it is stored on the same VPS it protects, a root compromise exposes everything. At cloud migration, move to KMS.
- A developer who commits a secret in plaintext must be detected before the commit is pushed — add a pre-commit hook (e.g., `gitleaks`) and a CI secret scan.

**Test gates:** Secrets lint (no plaintext in repo); log-scrub test (PII does not appear in structured logs); gitleaks in CI.

---

## 8. UYAP Session Integrity

**Threats:**
- Unauthorized UYAP job submission (queuing a `uyap_document_send` without user confirmation)
- UYAP job replay (a confirmed job re-executed after success)
- UYAP session token exfiltration from the helper process

**Controls (ADR-002, SPEC-003, SPEC-001 §6.8):**
- `requires_user_confirmation = true` enforced on all UYAP-affecting job kinds; the API's job state machine prevents `running` without `confirmed_by_user_id`
- UYAP session never sent to the cloud API; the helper acts on the user's machine under the user's own credentials
- Job IDs are UUIDs (non-guessable); confirming a job requires the correct job ID + authenticated user with `uyap_job:confirm` permission
- `audit_event` written when a UYAP job is confirmed and when it transitions to `running` or `failed`

**Residual risks:**
- The job confirmation dialog must display the full action summary (matter, court file, document name, action type) — a vague "confirm?" dialog is a UX-level UYAP abuse vector. Acceptance criterion in SPEC-003/018.
- If the helper process on the user's machine is compromised (e.g., by malware), the UYAP session is at risk — this is the user's trusted environment, not a server-side risk, but it is real. The helper should not persist UYAP session tokens after job completion.

**Test gates:** Job state machine test (confirmed_by_user required for uyap_document_send) ✅; confirmation dialog contract test (SPEC-018) — UI implemented with confirmation button on awaiting_user jobs.

---

## 9. Infrastructure (VPS / Network)

**Threats:**
- VPS root compromise → full DB + secrets access
- Hetzner account compromise → server deletion or snapshot exfiltration
- Network sniffing between services (if not all internal traffic is localhost)

**Controls (D1/D21/D22, SPEC-007):**
- Only ports 80/443 exposed via Caddy; DB, PgBouncer, MinIO, and internal service ports are firewall-blocked from the public internet
- VPS disk-level encryption (D10)
- Off-VPS backup: encrypted pg_dump + object store versioning; backup bucket in a separate Hetzner account or region
- Internal services communicate over Docker's internal network (not exposed)
- TLS terminates at Caddy; internal service traffic is on the Docker network (localhost)

**Residual risks:**
- Single-node MVP: a VPS failure or root compromise means all-services-down. Backups are the recovery path. **Tested restore drill (T4) is non-negotiable before pilot** — an untested backup is not a backup.
- Hetzner account security (2FA, API key scope) is a separate operational requirement outside this threat model but equally important.
- At cloud migration, the threat model expands to include cloud IAM misconfiguration, S3 bucket ACL mistakes, and managed service API keys — revisit at that time.

**Test gates:** Restore drill (T4); firewall rule verification; backup integrity check in CI.

---

## Priority Summary

| Priority | Threat | Current Status | Gate |
|---|---|---|---|
| P0 | Tenant RLS bleed | ✅ green in CI | T1/T2 launch-blockers |
| P0 | Bridge DNS rebinding + token replay | ✅ implemented + tested (T7) | T7 launch-blockers |
| P0 | UYAP job confirmation bypass | ✅ state machine + UI implemented | SPEC-003 + test |
| P0 | Secrets in plaintext | ✅ implemented — SOPS + age encryption, `verify-secrets.sh` CI gate, per-tenant envelope encryption (AES-256-GCM), 12 unit tests | T5 launch-blockers |
| P0 | VPS restore drill | ⚠ T4 | T4 launch-blockers |
| P1 | Prompt injection via document content | ⚠ claim-verify layer | SPEC-017 eval |
| P1 | PII masking NER quality (Turkish) | ⚠ ADR-005 open sign-off | ADR-005 + masking test |
| P1 | MFA not enforced for uyap_job:confirm | ✅ implemented — `mfa_verified` JWT claim + `confirmJobAction` gate | 3 unit tests |
| P1 | JWT empty-roles-claim falls through | ⚠ needs assertion | auth middleware CI |
| P2 | Presigned URL TTL / blob leakage | ⚠ config + test | SPEC-007 |
| P2 | Helper update channel integrity | ✅ implemented — Ed25519 signed manifests, sha256 artifact verification, auto-update poller with graceful failure; release script supports macOS notarization + Windows Authenticode | T6 tests (7 checker + 5 manifest + 4 workflow) |
| P2 | Native messaging host (extension ↔ helper) | ✅ implemented — 4-byte length-prefixed stdio protocol, `MAX_MESSAGE_SIZE` guard, `ExtensionMessageEnvelope` id correlation, `bridge.extension_message` audit events; extension requests only `avukat.uyap.gov.tr/*` host permissions, no cookie/credential access | 31 portal tests |
| P2 | UYAP sync review bypass | ✅ implemented — `UyapSyncReview` with `pending_review`/`approved`/`rejected`/`auto_applied` status; web `SyncReviewPanel` with approve/reject flow; diffs visible before any local data modification | 6 sync-review tests |
| P2 | age key stored on-VPS | ⚠ ops procedure | ops runbook |
| P3 | e-Devlet federation trust | deferred | at federation time |
| P3 | Deny-override permission_grant | deferred | before fine-grain RBAC ships |

---

## Mode 1 caveat (ADR-005 §"Phased compliance")

The system currently operates in **Mode 1 (dev/non-compliant)**: PII masking, processing-basis enforcement, and region routing are **not yet active**. The threats marked P1 above (PII masking NER quality, prompt injection) are **not yet exposed** because no real müvekkil data flows through external providers — stub providers return deterministic test output. These threats become live when Mode 2 is activated (gated by `product/launch-blockers.md`). The controls (adapter interfaces, hosting classifications, audit structures) are designed and coded; enforcement is what's deferred.

---

*Update this document when new attack surfaces are introduced (cloud migration, e-Devlet federation, local-helper model, kurumsal_ws). Each new ADR or SPEC that adds an external boundary should include a "Threat surface" section linking back here.*
