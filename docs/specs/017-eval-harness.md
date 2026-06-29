# SPEC-017: AI Evaluation Harness

**Status:** draft
**Implements:** ADR-005 ("eval harness from day one"), consolidates SPEC-004 §11b + SPEC-012 §6 references
**Depends on:** SPEC-004 (AI flow), SPEC-005 (retrieval), SPEC-012 (tools)

**Implementation gate:** no AI feature is production-ready until this harness runs in CI against the real pipeline. A unit test over mock data is not an AI eval gate.

## 1. Purpose

The **mandatory quality gate** for the AI. "Verified answers" is only a truthful claim if it's measured; without this, retrieval/answer quality regresses silently and provider/model swaps (DeepSeek, Hermes, rerankers, embeddings) can't be compared. This spec consolidates the eval references that were scattered across SPEC-004/012 into one buildable place.

## 2. Location & shape

```
docs/specs/eval/
  golden/            # versioned golden cases (YAML/JSON)
  fixtures/          # anonymized source docs/kararlar for the cases
  thresholds.json    # per-metric gate thresholds (ratcheted over time)
```
The **runner** lives in `apps/api`'s test suite; it executes the golden set against the real RAG pipeline (retrieval → rerank → mask → LLM → verify) and emits a JSON report.

## 3. Golden case format

```ts
type GoldenCase = {
  id: string;
  mode: 'qa' | 'draft' | 'missing_doc_check';
  question: string;
  matterFixture?: string;           // which fixture doc set
  expected: {
    mustCiteDocIds?: string[];      // a correct answer cites these
    mustContain?: string[];         // substrings/claims that must appear
    mustNotContain?: string[];      // hallucination traps
    acceptableAnswers?: string[];   // for fuzzy match
    shouldRefuse?: boolean;         // insufficient-sources cases
    numbers?: string[];             // exact numbers/dates that must be right
  };
};
```
The set deliberately includes **refusal cases** (insufficient sources) and **hallucination traps** (a near-but-wrong number/precedent), and grows from real **anonymized** pilot queries.

## 4. Metrics

| Metric | Definition | Why |
|---|---|---|
| **Retrieval recall@k** | fraction of cases where a required source chunk is in top-k (post-rerank) | retrieval quality (rerank lever, SPEC-004 §5) |
| **Citation correctness** | fraction of returned citations that validate (doc/page/snippet) | citations are real |
| **Hallucination rate** | fraction of answered claims unsupported by cited sources | → target 0 |
| **Number/date accuracy** | exact-match rate of numeric claims vs source | catches "5 yıl" vs "10 yıl" |
| **Refusal calibration** | correct-refusal rate on `shouldRefuse`; false-refusal rate on answerable | not over/under-refusing |
| **Groundedness** (optional) | LLM-as-judge support score | secondary signal |

## 5. CI gate

- The runner produces `eval-report.json`; CI **fails** the build if any metric is below its threshold in `thresholds.json`.
- Thresholds **start lenient and ratchet up** as the golden set and system mature.
- A **provider/model change** (DeepSeek↔Hermes, reranker, embedding model/dimension) **must re-run** the eval before rollout; the report records provider/model/embedding/reranker versions used, so regressions are attributable.
- Runs are cheap-model-friendly where possible; private fixtures use the local/sensitive path (no external leak).

## 6. Process

- New AI features ship **only** past the gate (ADR-005).
- The golden set is curated with the **avukat** (real questions + known-correct answers + citations) — same intake spirit as SPEC-013/014.
- Each production incident ("AI said X wrong") becomes a new golden case (regression test).

## 7. Acceptance criteria (testable)

1. The runner executes the full pipeline on the golden set and emits a metrics report.
2. CI fails when hallucination rate or citation correctness drops below threshold.
3. A refusal case that gets answered (instead of refused) fails the refusal-calibration check.
4. Swapping the embedding/reranker/LLM re-runs eval and records versions in the report.
5. Private fixtures never leave the tenant boundary unmasked during eval.
6. The gate is wired into CI and fails on threshold regression before deployment.

## 8. Open questions

- Initial threshold values per metric (set with the first golden set + avukat).
- Golden-set size target for the pilot (recommend 50–100 cases to start).
- Whether to include a small **Turkish OCR** eval slice here or keep it in SPEC-005 (recommend a shared `eval/` with an OCR subset, since OCR feeds retrieval).
