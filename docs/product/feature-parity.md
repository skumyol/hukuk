# Feature Parity — Legacy Plan → Current Specs

Maps the features from the original (legacy) design doc and the competitor (DavaProWeb/İcraPro) onto current specs, so nothing high-value is silently lost. The legacy design doc itself was removed in the web-first reset; this table is its feature inventory reconciled against today's specs.

## Already captured ✅

| Feature (legacy / competitor) | Where it lives now |
|---|---|
| Programmatic citations (model never writes citation strings) | SPEC-004 §8 |
| Hallucination guard / claim + number/date verification | SPEC-004 §8 |
| Answer contract (refuse below confidence) | SPEC-004 §9 |
| Dual evidence: `legal_source` vs `operational` notes | SPEC-001 §6.5, SPEC-012 |
| PII masking before external inference | SPEC-004 §6, ADR-005 |
| Sandboxed ToolValidator (call caps, injection sanitization) | SPEC-012 §4 |
| Agent tools: Yargıtay/Danıştay/AYM/emsal/mevzuat search, pin_precedent, summarize | SPEC-012 §3 |
| Token-budget manager (history compression) | SPEC-012 §6 |
| UDF (UYAP) parser | SPEC-005 §5 |
| Hybrid search (FTS + vector + RRF) | SPEC-004 §5 |
| Backup / export / KVKK flows | SPEC-007, SPEC-001, SPEC-006 |
| Agenda: hearings + interim decisions + deadlines | SPEC-001 §6.4, SPEC-009 |

## Missing — high edge, compliant, worth pulling off 🟢

These are real differentiators the legacy plan had (or the competitor ships) that no current spec covers. Each is registered below.

| Feature | Why it's an edge | New home |
|---|---|---|
| **Deadline / süre engine** (HMK/CMK/İYUK working-day, tatil, tebliğ-based computation) | Missed legal deadline = malpractice. Auto-computing + verifying süreler is the single biggest trust feature; AI can surface "you have 7 days left" proactively. | **SPEC-013** (this batch) |
| **Legal calculators** — harç, gider avansı, masraf, **faiz** (yasal/avans/temerrüt), vekalet ücreti tarifesi | Turkish lawyers compute these constantly; DavaProWeb advertises "dava açarken gider/harç/masraf hesaplama." Deterministic, no PII, high daily value. Implement after the deadline engine v0 proves the versioned-rule pattern. | **SPEC-013** (later slices) |
| **Dilekçe / document templates** (petition & contract templates with variable fill, AI-assisted drafting) | "Özel dilekçe hazırlama" is a core competitor feature; pairs with `draft_document` (SPEC-012) for a real drafting product. | **SPEC-014** (draft — Turkish-lawyer MVP/risk and activation answers received; risk/schema/status DB migration approved for implementation; system-template activation still blocked on 3-5 anonymized samples per MVP template, validator tests, UYAP/export tests, and versioned lawyer review metadata) |
| **Audio transcription** (Whisper) — hearing recordings / voice notes → searchable text → into RAG | Few competitors do this; turns a duruşma recording into citable, searchable evidence. Local/self-host = KVKK-safe. | **SPEC-015** (planned) |
| **Context / knowledge graph** (entities + relations per matter; multi-hop "who paid whom when") | Multi-hop legal reasoning across a case; a genuine AI edge. Heavier; roadmap, not MVP. | **Roadmap** (D33) |
| **Flexible reporting** (customizable reports: enforcement throughput, deadline risk, collections) | Competitor table-stakes; partly in Slice 6. | SPEC-007/Slice 6; dedicated spec if needed |
| **Multi-agent orchestration** (research → draft → analyze → verify) | Quality on complex tasks; deferred until single-orchestrator quality is proven on the eval set. | Roadmap (post-MVP) |

## Deliberately deferred (compatible, additive)

İcra execution workflows, multi-agent orchestration, context graph, native mobile, official UYAP API — all remain out of the dava-MVP scope by design (architecture §14), not lost.

## Net

The verification/agent/RAG brains from the legacy plan are preserved and now better-specified. The genuinely missing pieces are **legal computation** (deadlines + calculators — the biggest practical edge), **drafting templates**, and **audio transcription** — all KVKK-friendly (deterministic or self-hostable). They are registered as SPEC-013/014/015 below.
