# ADR-004: Multi-Tenancy via PostgreSQL Row-Level Security

**Status:** Accepted. Implements `system-architecture.md` D3/D4 / Layer 1.
**Related:** ADR-006 (data residency / single-tenant option), ADR-005 (AI data flow).

## Context

HukukAI stores multiple law offices' case data in one platform. A leak of one tenant's dava/müvekkil data to another is a catastrophic KVKK breach and an existential trust failure for a legal product. Tenant isolation therefore cannot rely on developers remembering to add `WHERE tenant_id = ?` to every query — one missed filter is a breach. Isolation must be **enforced by the database**.

## Decision

**Single shared PostgreSQL database; isolation enforced by Row-Level Security (RLS).** (Self-managed Postgres on the VPS for MVP; Aurora/Cloud SQL after migration — RLS is identical on both.)

1. **`tenant_id` on every tenant-owned table** (UUID, not null). Global reference data (e.g., court lists, mevzuat cache that is public) is explicitly marked and exempt.

2. **RLS enabled and FORCED on every tenant-owned table.** Policies restrict all of `SELECT/INSERT/UPDATE/DELETE` to rows where `tenant_id = nullif(current_setting('app.current_tenant', true), '')::uuid`. Missing tenant context returns no rows instead of throwing, and `FORCE ROW LEVEL SECURITY` ensures even the table owner is subject to policy.

3. **Connection-scoped tenant context.** The application connects as a **non-superuser, non-`BYPASSRLS`** role. At the start of handling each request (after auth resolves `tenant_id` from the token claims), it runs `SET LOCAL app.current_tenant = '<uuid>'` inside the request transaction. `SET LOCAL` scopes it to the transaction so a pooled connection never leaks tenant context to the next request.

4. **Connection pooling** (PgBouncer on the VPS; RDS Proxy after cloud migration) in a **transaction/pinning-aware** configuration, so `SET LOCAL` + transaction semantics behave correctly under concurrency.

5. **Defense in depth, not instead-of-app-checks.** The API still scopes queries and checks RBAC; RLS is the backstop that makes a missed app-level filter non-exploitable. Both layers must agree.

6. **Narrow, audited escape hatch.** A separate **maintenance/job role** may set tenant context per tenant for background jobs (e.g., document processing). Cross-tenant internal analytics use a **separate read replica + read role** outside the app path and never serve tenant requests. No app code path runs with `BYPASSRLS`.

7. **Migration guardrail.** A CI lint/migration check **fails any new tenant-owned table that lacks `tenant_id` + an RLS policy**. This makes "secure by default" mechanical, not a review gamble.

## Rationale

RLS turns isolation into an invariant of the data layer. The threat we most fear — an ordinary application bug — cannot cause cross-tenant disclosure because the database itself filters rows by the connection's tenant context. Shared-DB + RLS is the right cost/strength balance at early scale: cheap to operate, strong enough that a single bug isn't a breach, and standard PostgreSQL (no exotic infra), so it survives the VPS→cloud move unchanged. A pinning-aware pooler + `SET LOCAL` is the known-correct way to keep tenant context from bleeding across pooled connections.

## Alternatives considered

- **App-layer filtering only** — rejected: a single forgotten predicate is a KVKK breach; no safety net.
- **Schema-per-tenant** — rejected for the default: migration fan-out across thousands of schemas, connection/search_path complexity, and pooling friction outweigh benefits at MVP tenant counts.
- **Database-per-tenant** — **retained as the enterprise / TR-resident option** (ADR-006), where a customer's contract requires physical/logical separation. The codebase stays compatible by never assuming a shared DB beyond the RLS context mechanism.
- **Citus / sharded multi-tenant** — premature; revisit only at large scale.

## Consequences

- Every model/table definition carries `tenant_id` and ships with an RLS policy in the same migration.
- The application DB role is deliberately **unprivileged** (no `BYPASSRLS`, no superuser). Operational tooling that must cross tenants is a separate, audited role/runner.
- **Tenant-isolation tests are a required CI gate** (see testing below) and must pass before any business-logic merge.
- Background workers must set tenant context explicitly per job; "global" jobs that touch many tenants iterate tenant-by-tenant under each tenant's context.
- Moving a large tenant to a dedicated DB later is supported (ADR-006) and is a data-migration exercise, not a code rewrite.

## Testing (required)

- **Negative isolation tests:** with tenant A's context set, assert zero visibility/mutation of tenant B's rows across every entity — run in CI on every PR.
- **Context-leak test:** reuse a pooled connection across two simulated requests with different tenants; assert no bleed.
- **Policy coverage test:** enumerate tenant-owned tables and assert each has RLS enabled + a policy (fails on any new unguarded table).

## Open questions

- PgBouncer transaction-mode pinning is validated locally in Slice 0 through the `hukukai_app` alias; keep this test green in CI as the pooler configuration evolves.
- Whether some high-volume read paths warrant a tenant-scoped materialized view for performance.
- Handling of users who belong to multiple tenants (büro + personal) — likely separate memberships, tenant chosen per session; confirm during identity design.
