# packages/config

Shared TypeScript / quality configuration presets. **Cross-cutting** (`docs/architecture/system-architecture.md`, Layer 10 / D21).

## Role

One place for the baseline `tsconfig` and shared compiler/quality settings that every app and package extends, so the monorepo stays consistent. Lint/format is Biome (`hukukai/biome.json`).

## What belongs here

- `tsconfig.base.json` — strict TypeScript baseline extended by each workspace.
- Future: shared lint rule presets, including the **architecture guardrails** — e.g., import-boundary rules that stop one bounded-context module from reaching into another's internals (D12), and the check that every new tenant-owned table ships with RLS (enforced in CI, ADR-004).

## Current state

Holds the base tsconfig. Guardrail presets to be added as the codebase grows.
