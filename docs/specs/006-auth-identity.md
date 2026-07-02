# SPEC-006: Auth & Identity

**Status:** draft
**Implements:** D8/D23 (committed identity), `system-architecture.md` Layer 2
**Depends on:** SPEC-001 (`app_user`, `role_assignment`, `permission_grant`), SPEC-002 (token→tenant)

## 1. Purpose

Defines authentication and identity: how users log in, MFA, recovery, session/token lifecycle, the claims that drive tenancy + RBAC, and the federation path to e-Devlet/e-İmza. This must exist **before Slice 0** — it is the security boundary of a multi-tenant KVKK product.

## 2. Decision

**Ory Kratos**, self-hosted on the EU VPS (Docker, behind Caddy), is the identity provider: it owns credentials, MFA/TOTP, account recovery, and email verification. The HukukAI **API** is the authorization authority: after Kratos authenticates a user, the API resolves the user's tenant membership + roles and mints a **short-lived tenant-scoped JWT** used by the web app and to set `app.current_tenant` (SPEC-001 §5).

Rejected: hand-rolled auth (never for compliance); managed IdP now (Cognito/Auth0 — cost/coupling on a VPS, deferred to cloud migration); a TS-only lib (viable but Kratos gives standards-based flows + a clean federation path with less bespoke security code).

## 3. Identity model

- **Kratos identity** ↔ **`app_user`** (1:1) via `app_user.kratos_id` *(add this column to SPEC-001 §6.1)*. Kratos stores credentials; `app_user` stores the tenant membership/profile.
- A user belongs to **one tenant** in MVP (multi-tenant membership is an open question, SPEC-001 §9). `tenant_id` + `roles` are resolved by the API from `role_assignment`, **not** stored in Kratos.
- Roles: `admin|avukat|katip|stajyer|muhasebe` (SPEC-001).

## 4. Token model

- **Session JWT** minted by the API after Kratos login. Claims: `sub` (user_id), `tenant_id`, `roles[]`, `iat`, `exp` (short, e.g. 15 min), `sid` (session id).
- **Refresh:** a longer-lived refresh token (httpOnly, secure cookie) → `auth.refresh` rotates both the access JWT and refresh token. Refresh tokens are stored as **SHA-256 hashes** in the `refresh_token` table (SPEC-001 §6.1) — never plaintext. On refresh, the used token is revoked and a replacement token is inserted in the same tenant-scoped transaction as the `auth.refresh` audit event. Revocation: `revoked_at` timestamp on logout, role change, or suspected compromise. TTL: 7 days. The token is resolved via a `SECURITY DEFINER` function (`resolve_refresh_token`) because RLS requires tenant context that doesn't exist yet at refresh time.
- **Signing:** asymmetric (EdDSA/RS256); the API exposes a JWKS endpoint so the helper/other services can verify. Keys in the secret store (D10), rotated via runbook.
- **On role/permission change:** access tokens are short enough that changes propagate within the access-token TTL; critical revocations also invalidate the session id and revoke all refresh tokens for that session.

## 5. Flows

- **Login:** Kratos browser flow (identifier + password) → on success the API issues the session JWT + refresh cookie.
- **MFA:** TOTP enrollment + challenge via Kratos; required for `admin`, optional-but-encouraged for others (configurable per tenant).
- **Recovery:** Kratos email recovery flow (rate-limited). Account recovery never exposes whether an email exists (no enumeration).
- **Verification:** email verification on new accounts.
- **Logout:** revokes the refresh token + Kratos session.
- **Invite/provisioning:** an `admin` invites a user (email) → Kratos registration flow scoped to the tenant → `app_user` + `role_assignment` created. No open self-signup in MVP (B2B).

**Auth bootstrap (RLS chicken-and-egg):** Login and refresh need to resolve `app_user` / `refresh_token` by Kratos identity or token hash *before* tenant context (`SET LOCAL app.current_tenant`) can be set. RLS blocks these reads without tenant context. The solution is two `SECURITY DEFINER` SQL functions (owned by the superuser role, executable by the app role):
- `resolve_app_user_by_kratos(kratos_id, email)` — returns the matching `app_user` row (minimum fields: id, tenant_id, email, is_active, kratos_id).
- `resolve_refresh_token(token_hash)` — returns the matching `refresh_token` row (tenant_id, user_id, session_id, expires_at, revoked_at).

These are the **only** sanctioned RLS bypass paths in the app runtime — no superuser/admin DB connection. They are read-only (`STABLE`), narrowly scoped, and audited via `audit_event` on login/refresh. (SPEC-001 §5, architecture doc Layer 1.)

## 6. API methods (extends SPEC-002)

- `auth.session` → current session (alias of `session.me`).
- `auth.refresh` → rotates access JWT and refresh token (uses refresh cookie). · perm: valid refresh
- `auth.logout` → revoke. · perm: authenticated
- `user.invite` `{ email, roles }` → `{ userId, inviteSent }` · perm: `admin`
- `user.list` / `user.updateRoles` / `user.deactivate` · perm: `admin`
- Kratos UI flows (login/recovery/settings) are served by Kratos + a thin self-service UI, not these RPCs.

## 7. Federation path (later, not MVP)

e-Devlet / e-İmza / mobil-imza integrate as **OIDC/SAML identity providers in Kratos** (or via an OIDC broker). Because authorization (tenant/roles) is resolved by the API from `app_user`/`role_assignment`, adding a federated login does not change RBAC or the token model — only the authentication front door.

## 8. Validation rules & invariants

1. The API trusts **only** its own signed session JWT for authorization; it never reads roles/tenant from client input.
2. No password/credential material is stored in HukukAI tables — only in Kratos.
3. Recovery/login responses never reveal account existence.
4. MFA is enforced for `admin`.
5. Refresh tokens are httpOnly+secure, rotating, and revocable.
6. Every auth event (login, logout, refresh, recovery, role change, MFA enroll) writes an `audit_event`.

## 9. Acceptance criteria (testable)

1. A valid Kratos login yields a session JWT whose `tenant_id`/`roles` match `role_assignment`.
2. A tampered/expired JWT is rejected (`UNAUTHENTICATED`).
3. An `admin`-only method called with a non-admin token returns `FORBIDDEN`.
4. Recovery for a non-existent email behaves identically to an existing one (no enumeration).
5. Role change takes effect within the access-token TTL (or immediately on forced revocation).
6. Logout invalidates the refresh token (subsequent `auth.refresh` fails).
7. All auth events are audited.

## 10. Open questions

- Per-tenant MFA policy (force-all vs admin-only) default.
- Session JWT TTL + refresh TTL values.
- Whether to run Kratos' self-service UI or build a thin custom one for Turkish UX.
- Multi-tenant membership for one identity (büro + personal) — tracked in SPEC-001 §9.
