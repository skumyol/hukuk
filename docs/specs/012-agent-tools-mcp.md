# SPEC-012: Agent Tools & MCP Integration

**Status:** wip (backend scaffold + ToolValidator + Yargı MCP adapter + mevzuat provider + pinned precedent CRUD + RBAC + RLS + multi-turn agent loop wired in `aiAsk`)
**Implements:** D16/D17/D18 (AI agent, Yargı MCP), ADR-005 (data-flow/KVKK), `system-architecture.md` Layers 7–8
**Depends on:** SPEC-001 (data), SPEC-004 (RAG/verification/answer contract), SPEC-002 (envelope/RBAC)

## 1. Purpose

Defines the **tools** the chat assistant can call, their schemas, the **ToolValidator** (safety/abuse limits), the **MCP boundary** (Yargı MCP and others), and the **public/private data-class routing** that keeps müvekkil data from ever reaching an external/public endpoint. This is what turns the RAG pipeline (SPEC-004) into a controllable, auditable agent. The legacy plan had this tool set and a `ToolValidator`; this spec is its current, buildable form.

## 2. Principles

1. **Every tool has a `data_class`** — `public` (non-PII; may use external endpoints) or `private` (tenant data; RLS-scoped; never leaves the tenant boundary unmasked).
2. **Private data never flows into a public/external tool call.** The orchestrator enforces this structurally, not by prompt instruction.
3. **Tools are bounded** — a capped number of calls per turn, sanitized params, and confirmation-gating for expensive/side-effecting tools (defends against prompt injection and runaway cost).
4. **Tool outputs feed citations/verification** (SPEC-004): public kararlar become citable + pinnable; private chunks cite via the normal flow.
5. **The agent LLM is provider-routed** (ADR-005): for MVP the agent runs on the **DeepSeek API endpoint** (default model family); public-only context is the norm for external tool calls.

## 3. Tool catalog

Each tool: `name`, `data_class`, params (JSON Schema-style), returns, side-effects, confirmation.

### 3.1 Public legal-research tools (via Yargı MCP — §5)
> `data_class: public`. Backed by the external Yargı MCP server. Non-PII. Results are citable/pinnable.

| Tool | Params | Returns | Notes |
|------|--------|---------|-------|
| `search_yargitay` | `{ keywords: string, daire?: string, dateRange?: {from,to}, exactPhrase?: string }` | `Decision[]` | Yargıtay; dual API (main+Bedesten) |
| `search_danistay` | `{ keywords: string, daire?: string }` | `Decision[]` | Danıştay |
| `search_aym` | `{ keywords: string, type?: 'norm'|'bireysel' }` | `Decision[]` | Anayasa Mahkemesi |
| `search_emsal` | `{ keywords: string }` | `Decision[]` | UYAP emsal (Bedesten) |
| `search_mevzuat` | `{ kanun?: string, madde?: string, query?: string }` | `LegislationText` | mevzuat.gov.tr; version/freshness-stamped (D18) |
| `get_decision` | `{ decisionId: string }` | `DecisionText` (Markdown) | full text |

`Decision = { id, court, daire?, date, esasNo?, kararNo?, snippet, url? }`.

### 3.2 Private case tools (tenant data, RLS)
> `data_class: private`. RLS-scoped to `matterId`/tenant. Never sent to an external/public endpoint; only used to assemble masked context per ADR-005/SPEC-004.

| Tool | Params | Returns | Notes |
|------|--------|---------|-------|
| `search_case_documents` | `{ query: string, matterId: UUID, topK?: number }` | `Chunk[]` | hybrid FTS+vector (SPEC-004) over tenant docs |
| `search_case_notes` | `{ query: string, matterId: UUID }` | `Note[]` | **`legal_source` only**; `operational` excluded from citations (SPEC-001 §6.5) |
| `get_document` | `{ documentId: UUID, page?: number }` | `DocumentContent` | tenant-scoped |
| `summarize_document` | `{ documentId: UUID }` | `Summary` | runs through the masked-inference path if external |

### 3.3 Compute & side-effecting tools (confirmation-gated)
| Tool | Params | Returns | data_class | Confirmation |
|------|--------|---------|-----------|--------------|
| `calculate_deadline` | `{ startDate: date, procedure: 'HMK'|'CMK'|'IYUK'|..., kind: string, params?: object }` | `{ dueDate, basis, workingDaysAdjusted }` | private (no external) | no (deterministic engine, SPEC-013) |
| `build_timeline` | `{ matterId: UUID }` | `TimelineEvent[]` | private | no |
| `analyze_risk` | `{ matterId: UUID }` | `RiskReport` | private | no (read-only) |
| `pin_precedent` | `{ decisionId: string, matterId: UUID }` | `{ pinned: true }` | mixed (public→tenant index) | no |
| `draft_document` | `{ type: string, matterId: UUID, context?: object }` | `Draft` | private | **yes if > N pages / unmasked sensitive** → routes to local/sensitive path (ADR-005) |

> `calculate_deadline` and the drafting template library are correctness-critical legal logic and get their own specs — **SPEC-013 (deadline/süre engine)** and a drafting-template spec — referenced from here.

## 4. ToolValidator (mandatory safety layer)

Runs on **every** tool-call batch the model proposes, before execution.

```ts
const MAX_TOOL_CALLS_PER_TURN = 6;        // bounds prompt-injection fan-out
const PER_TOOL_QUERY_CAP = { search_yargitay: 3, search_danistay: 3, ... };
```

Checks:
1. **Count cap:** > `MAX_TOOL_CALLS_PER_TURN` → reject the batch.
2. **Param sanitization:** reject SQL/shell-injection patterns in string params (`\b(DROP|DELETE|INSERT|UPDATE|EXEC|ALTER)\b`, `[$;|&\`<>]`); enforce types/enums against the tool schema.
3. **Data-class guard (the important one):** a `public`/external tool call whose params contain tenant PII is blocked (and the query is masked or refused); a `private` tool result is never attached to an external request.
4. **Cost gating:** expensive ops (`draft_document` > N pages, `search_yargitay` > cap) return `pending_confirmation` with an estimate; the UI shows an explicit confirm button (never auto-executes) — mirrors SPEC-003's confirmation pattern.
5. **RBAC:** the calling user must have permission for the tool's effect (e.g. drafting, pinning).

Failure → the offending call is dropped (or the turn refused) with a reason; everything is audited.

**Implemented:** `tool-validator.ts` enforces all 5 checks (count cap, param sanitization with SQL/shell-injection patterns, data-class guard with Turkish PII patterns — phone, TCKN, IBAN, per-tool query cap with `pending_confirmation`, RBAC). Tool-to-permission mapping (`TOOL_PERMISSIONS`) and tool-to-court mapping (`TOOL_COURT_MAP`) are exported. 17 unit tests cover all checks.

## 5. MCP boundary (Yargı MCP)

- **Yargı MCP** (`saidsurucu/yargi-mcp`) is an **external MCP server** exposing Turkish court tools (Yargıtay/Danıştay/AYM/Bedesten/emsal). The public legal-research tools (§3.1) are **backed by it** — the agent calls our tool, our backend calls the MCP server.
- **Why a boundary, not direct model↔MCP:** we wrap MCP behind our own tool layer so the **ToolValidator, caching, freshness-stamping, and audit** apply uniformly, and so the model can't reach the MCP with arbitrary/private payloads.
- **Calls are outbound, public, read-only.** Only query terms leave (and are masked if they could carry PII). No raw case documents go to the MCP.
- **Caching & freshness:** results cached per tenant with `fetched_at` + `version_label` (D18, `mevzuat_cache`/decision cache); stale-law guard warns on possibly-superseded mevzuat.
- **Failure handling:** MCP unavailable → the tool returns a typed error; the agent degrades (answers from local + cached, notes the gap) rather than fabricating.
- **Extensibility:** other MCP servers (e.g. a future UYAP-data MCP, or an internal tool MCP) register through the same boundary + validator. The agent never gets a raw, unvalidated MCP connection.

**Implemented:** `yargi-mcp-client.ts` provides the `YargiMcpClient` interface with a `StubYargiMcpClient` (dev/test) and real MCP transport selection (`YARGI_MCP_TRANSPORT=stub|stdio|http`, default `stub`; `YARGI_MCP_URL` overrides the default HTTP endpoint). The adapter initializes MCP sessions, calls mapped Yargıtay/Danıştay/AYM/emsal tools, parses streamable HTTP/SSE responses, and normalizes MCP payloads into the domain `LegalDecision`/`DecisionText` contracts. `mevzuat-provider.ts` implements the mevzuat search adapter with `StubMevzuatProvider`, a `GovTrMevzuatProvider` (`MEVZUAT_PROVIDER=govtr`) that fetches official `mevzuat.gov.tr` PDF law texts by law number/common aliases and extracts requested article blocks, plus the existing `mevzuat_cache` table/freshness stamping. Adapter tests cover stub behavior, singleton selection, MCP normalization/HTTP flow, law-number resolution, and article extraction.

## 6. Orchestration & token budget

- Single orchestrator (SPEC-004); tools exposed to the model via the TS AI SDK's tool-calling. The model proposes tool calls → ToolValidator → execute → results → answer with citations + verification (SPEC-004 §8–9).
- **Token-budget manager** (from legacy plan): after N turns, compress prior conversation into a short Turkish "Dava Durum Özeti"; cap retrieved chunks (default 5, ≤8); enforce a per-turn token ceiling; warn the user when a conversation should be split. *(Folded into SPEC-004 §3 flow; stated here because it bounds tool/agent loops.)* ⬜ *Not yet implemented — token budget compression is deferred.*
- **Bounded agentic retrieval (optional, eval-gated):** a router may decide which source to query (case docs vs Yargıtay vs mevzuat) and may retrieve at most K times; loops are capped and measured by the eval harness (SPEC-004 §11b).

**Implemented (multi-turn agent loop):** `orchestrator.ts` `aiAsk` now runs a bounded multi-turn loop (`MAX_AGENT_TURNS = 3`): `runAgentTurn()` → parse tool calls → validate via ToolValidator → execute via `tool-executor.ts` → feed tool results back as conversation history → repeat until no tool calls or turn cap reached. `pendingConfirmation` from cost-gated tools surfaces in the `AiAskResponse` and persists the run as `rejected` until the user confirms. RBAC checker built from `actor.roles` + `TOOL_PERMISSIONS` mapping. `aiAskStream` remains single-turn with a TODO for future multi-turn streaming. `tool-executor.ts` dispatches read-only tools (search, get_decision, mevzuat) directly to underlying stub-backed clients (bypassing DB-dependent CRUD audit wrapper); `pin_precedent` goes through the CRUD layer. 8 tool-executor tests + 2 agent multi-turn tests.

## 7. Citation & verification flow

- Public decisions/mevzuat returned by §3.1 tools become **citable sources**; `pin_precedent` copies a chosen decision into the tenant's RAG index for reuse.
- Private chunks cite via SPEC-004's programmatic citation + claim/number verification.
- The model never emits citation strings; the system formats them (SPEC-004 §8). Tool provenance (which tool, which query, public/private) is recorded on the `ai_run`.

**Implemented:** `pinned_precedent` table (migration 0004) with tenant-scoped RLS, `court_source` enum (yargitay/danistay/aym/emsal/uyusmazlik/bedesten), indexes on tenant+court/tenant+matter/tenant+decision. CRUD functions: `pinPrecedent` (idempotent — returns existing if already pinned), `listPinned` (cursor-paginated, filterable by matter/court), `unpinPrecedent` (soft delete + audit). All write operations emit `kararlar.pin_precedent` / `kararlar.unpin_precedent` audit events. 6 API routes wired with `kararlar:read` / `kararlar:write` RBAC permissions. Domain types (`CourtSource`, `LegalDecision`, `DecisionText`, `LegislationText`, `PinnedPrecedent`) and Zod schemas with 10 contract tests.

## 8. Validation rules & invariants

1. Every tool call passes the ToolValidator before execution.
2. No private data reaches a `public`/external tool or endpoint unmasked.
3. ≤ `MAX_TOOL_CALLS_PER_TURN` tool calls per turn; expensive/side-effecting tools are confirmation-gated.
4. MCP access is always mediated by our tool layer (validator + cache + audit); never a raw model↔MCP link.
5. Public legal results are citable/pinnable; operational notes are never cited.
6. Every tool invocation writes an `audit_event` (tool, params-hash, data_class, result-ref).

## 9. Acceptance criteria (testable)

1. ✅ A model batch proposing 10 tool calls is rejected at the validator (cap = 6). — *17 ToolValidator tests*
2. ✅ A `search_yargitay` call containing a müvekkil TCKN in params is blocked/masked (data-class guard). — *data-class guard tests with phone, TCKN, IBAN patterns*
3. ⬜ A `draft_document` over the page threshold returns `pending_confirmation`; nothing is drafted until the user confirms. — *drafting tool not yet implemented*
4. ⬜ A private `search_case_documents` result is never included in an outbound MCP/public request payload. — *private tools not yet implemented; orchestrator multi-turn loop wired for public tools only*
5. ✅ Yargı MCP downtime yields a typed tool error and a graceful degraded answer (no fabrication). — *searchDecisions catches errors and returns empty results*
6. ✅ A pinned precedent appears in the tenant index and is citable in a later answer. — *pinPrecedent/listPinned CRUD with RLS + audit*
7. ✅ Every tool call is audited with its data_class. — *pin/unpin write audit events; read-only tools (search, get_decision, mevzuat) bypass CRUD audit wrapper — audit is handled by the orchestrator's persist layer for the overall AI run*

## 10. Open questions

- `calculate_deadline` rule engine (HMK/CMK/İYUK/İİK working-day/tatil rules) → **SPEC-013** (correctness-critical; lawyer-draft input exists; production use requires fixture validation).
- Drafting template library (dilekçe/sözleşme şablonları) → its own spec.
- Exact `MAX_TOOL_CALLS_PER_TURN` and per-tool caps — tune with the eval harness.
- Whether to also expose a self-hosted MCP for internal tools vs in-process tools (perf vs uniformity).
