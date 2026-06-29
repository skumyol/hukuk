# Repository Guidelines

## Project Structure & Module Organization

The main implementation lives under `hukukai/`, a Bun workspace. Apps are in `hukukai/apps/`: `web` is the Next.js App Router frontend, `api` is the service skeleton, and `native-helper` is the local UYAP-adjacent helper. Shared code is in `hukukai/packages/`: `domain` for entity types, `contracts` for typed API/RPC contracts and tests, `ui` for design tokens and primitives, and `config` for shared TypeScript configuration. Product, architecture, ADRs, and build specs live under `docs/`; start with `docs/00-index.md`. Root `DESIGN.md` is the UI source of truth.

## Build, Test, and Development Commands

Run commands from `hukukai/` unless noted.

- `bun install` installs workspace dependencies.
- `bun run dev:web` starts the Next.js app on port 3000.
- `bun run dev:api` runs the API entrypoint.
- `bun run dev:helper` runs the native helper stub.
- `bun run build` builds/typechecks all workspaces.
- `bun run typecheck` runs `tsc --noEmit` across packages.
- `bun run test` runs Bun tests.

## Coding Style & Naming Conventions

Use TypeScript and ES modules. Biome is configured in `hukukai/biome.json`: 2-space indentation, 100-character line width, organized imports, and recommended lint rules. Avoid `any`; it is currently a warning. Keep React components in PascalCase, functions and variables in camelCase, and workspace package names under the `@hukukai/*` scope. Prefer shared contracts and domain types over duplicating shapes inside apps.

## Testing Guidelines

Tests use Bun’s test runner. Place tests near the code they verify with `*.test.ts`; existing examples are in `hukukai/packages/contracts/src/index.test.ts`. Run `bun run test` before handing off contract or domain changes, and run `bun run typecheck` for any TypeScript change.

## Commit & Pull Request Guidelines

Recent commits use short, imperative summaries such as `specs v1` and `Architecture baseline: ...`. Keep the first line concise and describe the changed area. Pull requests should include the purpose, affected apps/packages, commands run, linked specs or ADRs when relevant, and screenshots for UI changes.

## Security & Configuration Notes

Do not commit secrets, tenant data, UYAP credentials, or production legal files. Preserve the architecture invariants in `docs/architecture/system-architecture.md`: database-enforced tenant isolation, audited UYAP-affecting actions, and AI outputs treated as claims until verified.
