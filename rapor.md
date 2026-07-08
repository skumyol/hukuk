# HukukAI Critical Review Report

> **⚠ STALE — Historical reference only.** This report was written on 2026-06-28 when the codebase was scaffold-only. Most gaps listed below (DB, RLS, auth, RBAC, audit, job worker, masking, eval, UYAP bridge) have since been implemented. See `docs/00-index.md` for current status and `todos.html` for the up-to-date build roadmap.

**Date:** 2026-06-28  
**Scope:** review from practicing-lawyer, systems-engineering, and senior-software-developer perspectives.  
**Status:** architecture/specification maturity; implementation scaffold only.

## Executive verdict

The architecture is directionally strong for a Turkish legal-assistance product: web-first ERP, UYAP helper without credential storage, Postgres RLS, deterministic legal calculators, page-level citations, AI provenance, and a launch-blocker checklist.

The implementation is not production-ready. Current code under `hukukai/` is a scaffold: mock dashboard API/web data, helper capability JSON, no DB/auth/RLS/audit/AI/UYAP enforcement, and only a trivial mock-data test. No real tenant or real müvekkil data should be onboarded until `docs/product/launch-blockers.md` is closed.

## Avukat perspective

Strong decisions:

- UYAP actions are user-driven and audited, with no stored UYAP credentials.
- UYAP/UETS/AI-created deadlines enter as `needs_review`; an avukat confirms them.
- Deadline and money calculations are deterministic, not LLM-generated.
- AI answers require citations and verification status.
- Sensitive drafting can route to local-helper inference.

Risks:

- SPEC-013 has no lawyer-validated rule/tariff content yet.
- SPEC-014 system templates are not lawyer-approved yet.
- AI must not be marketed as "verified" until eval, masking, and citation verification are executable.
- The UI/product language must stay dava-first; icra remains secondary/dormant for MVP.

Pending lawyer inputs:

- `docs/product/avukat-gorusme-sure-hesaplama.md`
- `docs/product/dilekce-sablonlari.md`

## Systems-engineering perspective

Strong decisions:

- Postgres RLS as the tenant-isolation backstop.
- `SET LOCAL app.current_tenant` scoped per transaction.
- Append-only audit and exact money representation.
- Single-node VPS is acceptable for pilot if restore is tested.
- Helper loopback security design includes origin, token, session key, and DNS-rebinding checks.

Risks:

- PgBouncer transaction-mode pinning is a launch-blocking spike.
- Backups are not meaningful until a restore drill passes.
- Secrets, per-tenant data keys, and processor registry are not implemented.
- Helper code-signing and update integrity are required before distribution.
- Current helper cannot report `ready` in production terms.

## Senior software developer perspective

Current code health:

- `bun test`, `bun run typecheck`, and `bun run build` pass.
- The codebase is small and understandable.

Current code gaps:

- API has only `/health` and `/dashboard` mock response.
- Web imports `mockDashboard` directly.
- Helper prints static capabilities.
- Contracts are mostly TypeScript shape stubs, not schema-backed RPC contracts.
- No DB, migrations, RLS lint, auth middleware, RBAC, audit writer, job worker, provider router, masking gateway, or eval harness.

Priority implementation order:

1. Postgres + Drizzle migrations + forced RLS.
2. PgBouncer/`SET LOCAL` spike or defer PgBouncer.
3. Tenant-isolation negative tests and RLS coverage lint.
4. Ory/Kratos auth, JWT sessions, RBAC, audit writer.
5. Graphile Worker job backbone.
6. Dava-core RPC handlers and live dashboard.
7. Document pipeline.
8. Lawyer-validated legal calculators/templates.
9. AI masking/router/verifier/eval.
10. UYAP helper bridge and signed distribution.

## Documentation updates applied

- `plan.md`: now states scaffold readiness, revised MVP slices, and KVKK processing/transfer-basis posture.
- Duplicate `hukukai/plan.md` removed; root `plan.md` is the single product plan.
- `docs/product/launch-blockers.md`: expanded with lawful-basis modeling, processor registry, helper tests, mock-path removal, and lawyer-content gates.
- `docs/specs/001-data-model.md`: added `processing_basis_record`, `processor_registry`, `legal_basis`, and `transfer_basis`.
- `docs/specs/004-ai-workspace-contracts.md`: added processing/transfer-basis gate before external private-data calls.
- `docs/specs/003-uyap-helper-bridge.md`: made capability parity and non-stub readiness testable.
- `docs/specs/013-deadline-legal-calculators.md`: marked legal content blocked on lawyer fixtures.
- `docs/specs/014-document-templates.md`: marked system templates blocked on lawyer review.
- `docs/specs/017-eval-harness.md`: clarified that mock tests are not an AI eval gate.
- `docs/00-index.md`, `docs/specs/README.md`, and `todos.html`: aligned with the revised gates and implementation order.
