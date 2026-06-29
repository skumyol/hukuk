# ADR-002: UYAP Portal-Assist Boundaries

## Decision

UYAP-related automation starts as user-driven portal assist. HukukAI must not store UYAP credentials or perform unsupported background activity.

## Rationale

There is **no public developer API for the UYAP Avukat Portal** (verified — see `docs/engineering/upstream-references.md`). Individual lawyers authenticate with e-İmza/m-İmza/e-Devlet and work through the portal; every incumbent vendor therefore does portal-assist under the lawyer's own session. So this is not just the *safe* posture — it's the *only* path for solo/small offices. The safe launch posture is a helper that operates under the user's own session and requires confirmation for UYAP-affecting actions.

The one official API — **Kurumsal UYAP Web Servisleri** (SOAP/XML over a TT VPN lease line) — exists but is gated to institutions with **>4000 files**, under contract + fee. That makes it an **enterprise/high-volume tier**, not a general integration, and a future add-on (`kurumsal_ws` mode, SPEC-003 §1b).

## Consequences

- Every UYAP job has a user confirmation record.
- Failures are auditable and replayable.
- `portal_assist` (helper + e-İmza) is the MVP path; `kurumsal_ws` (official SOAP/VPN) is an additive **enterprise** mode for >4000-file institutions — same `job`/artifact model, different transport.
- Signing uses the user's existing PKCS#11 e-İmza middleware; we never reimplement signing crypto.
