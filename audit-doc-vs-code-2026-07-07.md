# Doc-vs-Code Audit — 2026-07-07

Scope: full audit of `todos.html`, `plan.md`, `docs/00-index.md` claims against the code under `hukukai/`.

## Verification method

Typecheck run per workspace (`tsc --noEmit`): **all 7 workspaces pass** (domain, contracts, ui, api, native-helper, web; `packages/config` has no checkable inputs — its typecheck script is a no-op). The Bun test suite could **not** be executed in the audit sandbox (Bun unavailable, network-restricted); test claims below are verified statically (files, test cases, CI wiring exist). Run `bun run test` locally to confirm the "483 total, 0 fail" claim.

Test inventory: **67 test files, ~610 test cases** across packages/apps. Note: `docs/00-index.md` says "360+ test files" — wrong unit; it should say test *cases*, and the count is stale.

## Slice-by-slice verdict

| Slice | Claimed | Verified in code | Verdict |
|---|---|---|---|
| 0 Foundation | done/wip | RLS SQL (82 policy stmts, FORCE RLS, idempotent), `refresh_token` w/ hash idx, SECURITY DEFINER bootstrap fns (migration 0000), audit `REVOKE ALL` applied in `migrate.ts`, Graphile `enqueueInTx`/`dispatchToGraphile`, rate-limiter + health in `modules/operations`, SOPS (`.sops.yaml`, `secrets-decrypt.sh`), Caddyfile, backup/restore-drill/cron scripts, dev/prod/staging compose, CI split into 4 jobs (fast / rls-isolation w/ services / contract-parity / ai-eval), `ENABLE_MOCK_DATA` gating in `web/proxy.ts` + `api/index.ts` | ✅ Matches |
| 1 Dava Core | done | 103 routes in `route-registry.ts` w/ permission scopes, dispatcher Zod pre-validation (`api/index.ts`), CRUD modules (matters, finance bigint `amount_kurus`, notes), deadline engine (engine/date-math/vacation-policies/rule-selection/ical-parser/holiday-sync + seeds), notifications/calendar, SSE (`events/hub.ts`+`bridge.ts`, `useSSEEvents`, `LiveUpdateProvider`), CSV import (`import/crud.ts` + integration test), all matter workspace tabs as live pages | ✅ Matches |
| 2 Documents | done | UDF parser + meta suggestions, 7-stage checkpoint/resume pipeline (`documents/worker.ts`), OCR adapter + Mistral provider, chunker, embeddings (stub/openai/ollama), storage adapter, viewer (`belgeler/[id]`, `document-viewer.tsx`), transcription (Whisper stub + timestamp chunker, `audio_start_sec` in schema) | ✅ Matches |
| 3 Kararlar | done | `yargi-mcp-client.ts`, `mevzuat-provider.ts`, `tool-validator.ts`, `pinned_precedent` migration 0004 + RLS hardening 0005, 6 kararlar routes | ✅ Matches |
| 4 AI Workspace | done | Two-stage masking (TCKN checksum, IBAN, etc. + NER via Ollama), basis gate, region router (`non_eu` rejected for private), agent loop (`MAX_AGENT_TURNS=3`, tool-executor), verify.ts, eval harness (~20 golden cases + CI gate job), streaming, masking preview, templates CRUD/export (DOCX/PDF/UDF), migration 0007 (risk_level/status enums + columns), 5 seeded MVP templates, petition prompts, reranker (Ollama bge) | ✅ Matches |
| 5A UYAP Bridge | done | Bridge server 127.0.0.1, Origin allowlist + Host loopback validation (`bridge/security.ts` + tests), pairing (single-use tokens, rate limits in `uyap/pairing.ts`), session registry, job CRUD + confirmation, helper discovery UI (`helper-bridge.ts`, `helper-status.tsx`) | ✅ Matches |
| 5B UYAP Workbench | done (todos.html, uncommitted) | UETS ingest (`uets-ingest.ts` + route + worker), artifact promotion (helper `artifact/promotion.ts` + `uyap.artifact.promote`), signed updates (`updates/` checker/manifest/apply + `release-helper.sh`), portal automation (Chrome MV3 `apps/uyap-extension/`, native messaging host, 6 page adapters, sync-review diff engine + web panel, HTML fixtures), MFA gate (`mfa_verified` JWT claim enforced in job confirm) | ✅ Matches todos.html |
| 6 Compliance | 3 of 4 done | KVKK export/shred/retention (`modules/compliance`, `tenant.export`/`tenant.shred`/`retention.*` routes), observability (otel/logger/Sentry middleware), backup worker + `backup.status`. **Reporting still todo** — confirmed: `/raporlar` (and `/belgeler` list, `/ayarlar`) are mock-gated `WorkAreaPage` placeholders | ✅ Matches |

## Findings (gaps & drift)

1. **Docs lag the code, not the reverse.** `plan.md` and `docs/00-index.md` still say "Slice 5B deferred" and "466 tests", while `todos.html` (working tree) and the code show 5B fully implemented (extension, native messaging, signed updates, UETS, MFA). Per your own source-of-truth rule these should be updated together — right now plan.md contradicts todos.html.
2. **33 uncommitted changes**, including the entire `apps/uyap-extension/` app, portal fixtures/tests, `release-helper.sh`, sync-review UI, and the todos.html/spec updates that describe them. The 5B work exists only in the working tree — commit it or the docs describe code that git doesn't have.
3. **Test-count wording**: "360+ test files" in 00-index.md should be "test cases"; actual is 67 files / ~610 cases (already past the "483" number in todos.html — those counters go stale fast; consider dropping exact counts from prose and letting CI be the source).
4. **`packages/config` typecheck is a no-op** (tsc finds no inputs), so `bun run typecheck` passing there is vacuous. Harmless, but worth an empty `tsconfig` include or removing the script.
5. **Genuinely open items are correctly labeled**: reporting UI, prod age keys, scheduled backup execution on VPS, staging VPS, NER quality benchmark, production provider config, legal/lawyer sign-offs (L1–L8), template activation gates. No "done" claim was found to be false.
6. **RLS lint exists** (`db:lint` / `rls-lint.ts`) but is not in CI's fast job — the rls-isolation job covers behavior; consider adding the lint as a cheap static gate.
7. Root `rapor.md` and `Indof_avutkat.md` (untracked) are not referenced from `docs/00-index.md` — either wire them into the doc map or remove, per your "sole source of truth" rule.

## Bottom line

The spec-driven claims are trustworthy: every "done" item sampled across all slices has corresponding, non-trivial code with tests. The main hygiene work is documentation synchronization (plan.md / 00-index.md vs todos.html), committing the 5B working-tree changes, and running the full test suite + DB-backed CI gates to re-confirm the green state.
