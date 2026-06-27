# Specs — Spec-Driven Development

This folder holds the **buildable specifications**: the layer between architecture decisions and code. A developer should be able to implement a slice from its spec without re-deriving design choices.

## The chain

```
plan.md  →  architecture/system-architecture.md  →  decisions/ADR-00X  →  specs/SPEC-00X  →  code + tests
(thesis)        (technical truth)                     (one decision)        (buildable detail)   (implementation)
```

- **ADRs** answer *what we decided and why*.
- **Specs** answer *exactly what to build*: schemas, contracts, message formats, states, validation rules, and acceptance criteria.
- Code implements a spec; tests verify the spec's acceptance criteria.

## Rules

1. **A spec is the source of truth for its surface.** If code and spec disagree, the spec is fixed first (or the code is), never left divergent.
2. **Every spec traces upward** to the ADR(s)/decisions it implements, and **downward** to acceptance criteria that are testable.
3. **No silent scope.** Anything a spec defers is listed explicitly under *Out of scope* / *Open questions*.
4. **Specs are present-tense and unversioned** (the repo history is the version history). Update in place.
5. A change that contradicts an ADR requires updating the ADR first.

## Spec index

| Spec | Title | Implements | Status |
|------|-------|-----------|--------|
| [000](000-spec-template.md) | Spec template | — | reference |
| [001](001-data-model.md) | Data model & RLS | ADR-004, ADR-007, Layers 1/4 | draft |
| [002](002-api-contract-dava-core.md) | API contract — dava core (Slice 1) | D11, Layers 3/4 | draft |
| [003](003-uyap-helper-bridge.md) | UYAP helper bridge protocol | ADR-002, ADR-003, Layer 5 | draft |
| [004](004-ai-workspace-contracts.md) | AI workspace contracts (masking, AiRun, answer contract) | ADR-005, Layer 7 | draft |
| [005](005-document-ingestion-pipeline.md) | Document ingestion pipeline | D15, Layer 6 | draft |

**Build dependency order:** 001 → 002 (+005) → 003 → 004. 001 is the keystone; 002 and 005 can proceed in parallel once 001 lands; 003 needs 001/002; 004 needs 001/005.

## Status values

`draft` (being written) · `review` (ready for team read) · `accepted` (build against this) · `superseded` (moved to `../_legacy/`).
