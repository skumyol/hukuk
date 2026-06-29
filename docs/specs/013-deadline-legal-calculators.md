# SPEC-013: Deadline & Legal Calculators Engine

**Status:** draft
**Implements:** D31 (legal computation), supports SPEC-012 `calculate_deadline`, `system-architecture.md` Layer 4
**Depends on:** SPEC-001 (`deadline`, money/ledger), SPEC-009 (alerts fire off computed deadlines)

**Legal-content status:** framework only. The rule/tariff content is blocked on practicing-avukat input in `docs/product/avukat-gorusme-sure-hesaplama.md`; no production deadline/calculator feature may ship until those answers are encoded as fixtures and pass tests.

## 1. Purpose

A **deterministic** engine that computes legal **deadlines (süreler)** and common **legal money calculations** (harç, gider avansı, masraf, **faiz**, vekalet ücreti). A missed süre is malpractice, so this must be exact, auditable, and explainable — and it's the single biggest day-to-day trust feature. **All logic is deterministic code over a versioned rule table — never an LLM.** The AI may *invoke* it as a tool and *explain* results, but never *computes* them.

## 2. Why deterministic (not AI)

LLMs miscount days and hallucinate rules. Deadlines and money must be reproducible and defensible in front of a client or bar. The engine is pure functions + a rule table validated by a lawyer; the AI's role is to *surface* ("you have 7 days left on X") and *cite the basis*, not to do arithmetic.

## 3. Deadline (süre) engine

### 3.1 Inputs
```ts
type DeadlineComputeRequest = {
  procedure: 'HMK' | 'CMK' | 'IYUK' | 'IIK' | 'custom';
  ruleKey: string;          // e.g. 'istinaf_temyiz', 'cevap_dilekcesi', 'itiraz'
  trigger: { kind: 'tebligat' | 'karar' | 'durusma' | 'manual'; date: ISODate };
  params?: Record<string, unknown>;  // rule-specific (e.g. miktar for thresholded periods)
};
```

### 3.2 Rules table (versioned, lawyer-validated)
- A data table `legal_deadline_rule(procedure, rule_key, period_days, basis_citation, counting: 'calendar'|'working', tebligat_offset_days?, notes, effective_from, effective_to)`.
- **Counting rules:** calendar vs working days; **adli tatil** (judicial recess, ~20 Jul–31 Aug) handling per procedure; if the last day is a **resmî tatil / hafta sonu**, roll to the next working day (per HMK/CMK rules).
- **Official-holiday calendar:** a maintained `holiday_calendar(date, name)` (resmî tatiller + adli tatil span) — updated yearly.
- Each computed result carries its **`basis_citation`** (e.g. "HMK m.345") so the answer is explainable.

### 3.3 Output
```ts
type DeadlineComputeResult = {
  dueDate: ISODate;
  counting: 'calendar' | 'working';
  basis: string;            // citation
  steps: string[];          // human-readable derivation (audit/explain)
  warnings?: string[];      // e.g. 'adli tatil uzatması uygulandı'
};
```
- The result can be **persisted as a `deadline`** (SPEC-001) with `source='ai_suggested'` → `confirmation='needs_review'` (a human confirms before it's a binding legal deadline). The engine never silently creates confirmed deadlines.

## 4. Legal calculators

All money in **kuruş** (ADR-007); all deterministic; each result carries its basis + derivation steps.

| Calculator | Inputs | Output | Basis |
|---|---|---|---|
| **Faiz (interest)** | principal_kurus, rate type (yasal/avans/temerrüt), start/end dates, optional rate overrides | accrued interest (kuruş) + breakdown | rate tables (TCMB/yasal), per-period |
| **Harç** | dava türü, dava değeri (kuruş), harç türü (başvurma/karar-ilam/peşin) | harç (kuruş) | yıllık Harçlar Tarifesi |
| **Gider avansı / masraf** | dava türü, taraf sayısı, tebligat sayısı, bilirkişi? | tahmini avans (kuruş) | yıllık gider avansı tarifesi |
| **Vekalet ücreti** | dava değeri/türü, sonuç | tarife ücreti (kuruş) | AAÜT (Avukatlık Asgari Ücret Tarifesi) |

- **Rate/tariff tables are versioned by year** (`effective_from/effective_to`), because they change annually. A calculation records *which version* it used (reproducibility).
- Faiz uses the §3 working-day/holiday calendar for period boundaries where relevant; partial-payment interaction uses the SPEC-001 ledger.

## 5. Integration

- Exposed to the agent as the `calculate_deadline` tool (SPEC-012 §3.3) and analogous `calculate_*` tools; `data_class: private` (no external), deterministic, no confirmation needed to *compute*, confirmation needed to *persist a binding deadline*.
- Deadlines feed **notifications/calendar** (SPEC-009): once persisted+confirmed, the alert windows (T-7/3/1/0) and iCal feed apply.
- Surfaced proactively in the UI ("Bu kararın istinaf süresi: 2 hafta — son gün 14.07.2026") with the basis citation and a one-click "add to deadlines (needs review)".

## 6. Validation rules & invariants

1. **No LLM computes a date or amount.** The engine is pure code over versioned tables.
2. Every result carries a **basis citation** + **derivation steps** (explainable, auditable).
3. Computed deadlines persist as `needs_review`; a human confirms before they bind.
4. Money is kuruş; tariff/rate versions are recorded with each calculation.
5. Holiday/adli-tatil rolling is applied per procedure.
6. Rule/tariff tables carry effective dates; an out-of-range date refuses rather than guesses.

## 7. Acceptance criteria (testable)

1. A known HMK istinaf scenario computes the correct `dueDate` with the right basis; a fixture suite (lawyer-provided) passes.
2. A deadline whose last day is a Sunday/resmî tatil rolls to the next working day.
3. A period spanning adli tatil is extended per the rule; the warning is emitted.
4. A faiz calculation over a date range reproduces an expected amount to the kuruş, using the correct annual rate version.
5. A harç/vekalet calc uses the year-correct tariff and records the version.
6. Computing a deadline persists it as `needs_review`, never `confirmed`.
7. A date outside any rule's effective range returns a refusal, not a guess.
8. The fixture suite includes at least 5-10 lawyer-provided examples from `docs/product/avukat-gorusme-sure-hesaplama.md`, covering süre counting, adli tatil, weekend/official-holiday rollover, and at least one money calculation.

## 8. Open questions (need legal input)

- The actual HMK/CMK/İYUK/İİK rule table (periods, counting, tebligat offsets) — **must be authored/validated by a practicing avukat**; this spec is the framework, not the legal content.
- Adli tatil exact spans + per-procedure applicability.
- Sourcing + update cadence for annual tariffs (Harçlar, gider avansı, AAÜT) and TCMB/yasal faiz rates.
- Whether tariff/rate tables are seeded data, an admin-editable table, or fetched.
