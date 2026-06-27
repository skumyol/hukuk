# HukukAI — Documentation Index

Single entry point for all project documentation. **Start at the top, follow the hierarchy.**

## Read in this order

| # | Document | What it is |
|---|----------|------------|
| 1 | [`../plan.md`](../plan.md) | **Product thesis** — vision, positioning, scope, MVP slices. Web-first Turkish legal practice platform; dava yönetimi primary, icra secondary. |
| 2 | [`architecture/system-architecture.md`](architecture/system-architecture.md) | **Canonical technical architecture** — bottom-to-top, every layer decided (D1–D22). The technical source of truth. |
| 3 | [`decisions/`](decisions/) | **ADRs** — one decision per file (see table below). |
| 4 | [`specs/`](specs/README.md) | **Buildable specifications** — schemas, contracts, protocols + acceptance criteria. What devs implement. |
| 5 | [`product/competitive-brief.md`](product/competitive-brief.md) | Competitor signal, table stakes, differentiation. |
| 6 | [`engineering/repo-structure.md`](engineering/repo-structure.md) | Doc tree + code tree + conventions. |

## Architecture Decision Records

| ADR | Decision | Status |
|-----|----------|--------|
| [ADR-001](decisions/ADR-001-web-first-native-helper.md) | Web-first product with native helper | Accepted |
| [ADR-002](decisions/ADR-002-uyap-portal-assist.md) | UYAP portal-assist boundaries (user-driven, no credential storage) | Accepted |
| [ADR-003](decisions/ADR-003-helper-web-bridge-security.md) | Native helper ↔ web bridge security (loopback, origin+token) | Accepted |
| [ADR-004](decisions/ADR-004-multitenancy-rls.md) | Multi-tenancy via PostgreSQL Row-Level Security | Accepted |
| [ADR-005](decisions/ADR-005-ai-provider-dataflow-kvkk.md) | AI provider, data flow & KVKK (masking gateway, EU inference) | Accepted (1 sign-off) |
| [ADR-006](decisions/ADR-006-data-residency.md) | Data residency (EU default + TR-resident enterprise tier) | Accepted (sign-off pending) |
| [ADR-007](decisions/ADR-007-money-and-ledger.md) | Money & ledger model (bigint kuruş, append-only ledger) | Accepted |

## Source-of-truth rule

```
plan.md  →  architecture/system-architecture.md  →  decisions/ADR-00X.md  →  specs/SPEC-00X.md
(thesis)        (technical truth, D1–D22)              (one decision each)      (buildable detail)
```

If the plan and the architecture doc disagree on a **technical** decision, the **architecture doc wins** and the plan is updated. If the architecture doc and an ADR disagree, the **ADR wins** (it is the most specific) and the architecture doc's decision entry is updated to match.

## Open business sign-offs (tracked in the architecture doc §13)

- Data residency: does any pilot/anchor customer contractually require data **in Turkey**? (ADR-006)
- AI: which hosted endpoint(s) per data class (EU-hosted for masked private data); ship the local-helper model in MVP? NER quality bar for masking. (ADR-005)
- Marketing claim: "EU-hosted, KVKK-compliant" replaces "Turkey-hosted" for the default tier. (ADR-006)

## Historical notes

Superseded material lives in [`_legacy/`](_legacy/) and is **not source of truth** — kept only for context.
