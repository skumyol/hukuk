# SPEC-013: Deadline & Legal Calculators Engine

**Status:** wip
**Implements:** D31 (legal computation), supports SPEC-012 `calculate_deadline`, `system-architecture.md` Layer 4
**Depends on:** SPEC-001 (`deadline`, money/ledger), SPEC-009 (alerts fire off confirmed deadlines)

**Legal-content status:** lawyer draft received in `docs/product/avukat-gorusme-sure-hesaplama.md`. This unblocks a **deadline-first v0 implementation**, not production legal sign-off. All seeded rules remain `requires_lawyer_review=true` until official-source validation and 20-50 lawyer-approved fixture scenarios pass.

## 1. Purpose

A **deterministic** engine that computes legal **deadlines (süreler)** and, in later slices, common legal money calculations (faiz, harç, gider avansı, masraf, vekalet ücreti). A missed süre is malpractice, so this surface must be exact, auditable, versioned, and explainable.

This is not an AI legal-answer feature. **No LLM computes a date or amount.** AI may invoke the deterministic tool and explain the returned basis, but the arithmetic and rule selection are pure code over versioned legal data.

## 2. Implementation Sequence

Build in this order:

1. **Deadline engine v0:** versioned deadline rules, official-holiday calendar, pure date math, compute API, optional persist-as-needs-review flow, tests.
2. **Case override layer:** structured assumption overrides with audit trail; no direct editing of computed final result.
3. **Money calculators:** faiz first, then harç/gider avansı/AAÜT, each with effective-dated rate/tariff tables and official-source validation.
4. **Admin/legal ops UI:** rule/tariff/calendar management after backend rules and validation exist.
5. **Template integration:** SPEC-014 may consume computed fields only after the relevant calculator is implemented.

Do not implement the full reference plan as one large task. Deadline v0 is the pickup point for developers.

## 3. Deadline Engine

### 3.1 Request and Response

`deadline.compute` is a pure calculation endpoint and does **not** persist by default.

```ts
type DeadlineComputeRequest = {
  matterId?: string;
  jurisdiction: 'HMK' | 'CMK' | 'IYUK' | 'IIK' | 'custom';
  ruleKey: string;
  triggerEvent:
    | 'tebligat'
    | 'tefhim'
    | 'gerekceli_karar_tebligi'
    | 'ilan'
    | 'ogrenme'
    | 'mahkeme_karari';
  triggerDate: ISODate;
  assumptions?: {
    courtGrantedExtensionDays?: number;
    judicialVacationApplicableOverride?: boolean;
    specialProcedureCode?: string;
  };
};

type DeadlineComputeResult = {
  dueDate: ISODate;
  ruleVersionId: UUID;
  confidenceLevel: 'lawyer_validated' | 'lawyer_draft' | 'system_estimate';
  requiresLawyerReview: boolean;
  basis: string;
  steps: string[];
  warnings: string[];
};
```

Persisting uses a separate action such as `deadline.createFromComputation`, which stores the result as `source='ai_suggested'` or another explicit computed source and `confirmation='needs_review'`. A computed deadline is never created as `confirmed`.

### 3.2 Versioned Rule Table

Add a global/reference table:

```text
legal_deadline_rule
  id
  rule_key
  jurisdiction
  procedure_type
  trigger_event
  duration_value
  duration_unit: day | week | month | year | working_day
  counting_method: calendar | working
  trigger_day_included
  last_day_holiday_policy
  judicial_vacation_policy
  legal_basis
  effective_from
  effective_to
  exceptions
  status: draft | active | deprecated
  requires_lawyer_review
  confidence_level: lawyer_validated | lawyer_draft | system_estimate
  source_ref
  created_at / updated_at
```

Rules are versioned. Never overwrite an old legal rule. For example, CMK istinaf has an old rule effective until `2024-05-31` and a new rule effective from `2024-06-01`.

Rule selection filters by `jurisdiction + rule_key + trigger_event` where `effective_from <= triggerDate` and `effective_to is null or triggerDate <= effective_to`. If no rule matches, the engine refuses instead of guessing.

### 3.3 Calendar Table

Add a global/reference table:

```text
legal_holiday_calendar
  id
  date
  name
  type: official_holiday | judicial_vacation | icra_special | weekend_override
  year
  source_ref
```

Weekend detection can be code-based; official holidays and court recess periods come from maintained annual data. Missing current-year holiday data should produce a warning or refusal depending on the rule's holiday policy.

### 3.4 Counting Rules

Lawyer-draft defaults:

- Default durations are calendar days; working days apply only when the rule explicitly says so.
- For day-based rules, the trigger day is excluded unless the rule says otherwise.
- Week/month/year rules use corresponding-day logic.
- Official holidays and weekends are included while counting, but if the last day lands on one, roll to the first working day.
- Judicial vacation is not a global pause. It is modeled per jurisdiction:
  - `hmk_extension`: HMK adli tatil handling, generally one-week extension when applicable.
  - `iyuk_extension`: İYUK çalışmaya ara verme handling, generally 7-day extension when applicable.
  - `cmk_extension`: CMK-specific handling, generally 3-day extension when applicable.
  - `does_not_apply`: no judicial vacation adjustment.
  - `icra_special`: İİK/enforcement-specific treatment; do not apply HMK adli tatil automatically.

Exact policy behavior must be encoded as fixture-tested pure functions, not scattered conditionals in handlers.

### 3.4.1 İYUK / administrative-justice timing

İdari yargı deadlines must be modeled as a separate rule family, not mixed into ordinary civil petition/response flows. Lawyer activation input confirms the İYUK m.8 counting anchor: periods begin on the day following tebliğ, publication, or announcement. General filing-period defaults are 60 days for Danıştay/idare mahkemesi cases and 30 days for vergi mahkemesi cases unless a special law provides otherwise.

Administrative-justice deadline requests must capture these structured fields before filing-ready output:

- Administrative act/procedure type.
- Tebliğ / written-notification date.
- Publication or announcement date, if applicable.
- Case type: iptal davası, tam yargı davası, vergi davası, etc.
- Competent court: idare mahkemesi, vergi mahkemesi, Danıştay.
- Whether a special statute provides a different period.
- Whether mandatory or optional administrative application was made.
- Whether an İYUK 10 or İYUK 11 process exists.
- Implied-rejection date, if applicable.
- Whether stay of execution (`yürütmenin durdurulması`) is requested.

For administrative templates, export is blocked unless notification/publication trigger, special-period check, competent court, and administrative-application status are entered and reviewed.

### 3.5 v0 Seed Rules

Seed the 12+ rules listed in `docs/product/avukat-gorusme-sure-hesaplama.md` as lawyer draft fixtures:

- HMK: cevap dilekçesi, cevaba cevap/ikinci cevap, istinaf, temyiz, bilirkişi raporuna itiraz.
- CMK: istinaf and temyiz old/new versions split at `2024-06-01`.
- İYUK: idare iptal, vergi iptal, istinaf.
- İİK: ödeme emrine itiraz, itirazın iptali, istihkak iddiası.

Every seeded v0 rule must use `requires_lawyer_review=true` and `confidence_level='lawyer_draft'`.

## 4. Case Override Model

The final computed due date is not manually editable. Users may override **assumptions**, then the engine recalculates.

Tenant-scoped table:

```text
deadline_override
  id
  tenant_id
  deadline_id
  override_kind:
    trigger_date | trigger_event | rule_version | extension_days |
    judicial_vacation_applicability | special_procedure
  old_value
  new_value
  reason
  legal_basis
  before_due_date
  after_due_date
  actor_user_id
  created_at
```

Every override writes an `audit_event`. Override APIs require a permission such as `deadline:confirm`. The UI must show system-calculated result, lawyer override, reason, user, timestamp, and before/after calculation.

## 5. Money Calculators (Later Slices)

Money calculators follow the same deterministic, versioned pattern but are not part of deadline v0.

| Calculator | Data model | Core behavior |
|---|---|---|
| Faiz | effective-dated rate table | Split date range at rate changes; compute each period separately; record day-count basis. |
| Harç | yearly tariff snapshot | Select tariff by filing date; support nispî/maktû and min/max where applicable. |
| Gider avansı | yearly item tariff | Parameterized items such as tebligat, taraf, tanık, bilirkişi, keşif, posta. |
| AAÜT | yearly bracket table | Kademeli/bracket calculation; record tariff version. |

Do not seed current rates or tariffs from informal notes alone. Values must be verified from official/current sources at implementation time and stored with `source_ref`, `effective_from`, and `effective_to`.

## 6. Integration

- SPEC-012 exposes `calculate_deadline` as a private deterministic tool. No external provider call is needed.
- SPEC-009 notifications and iCal feed only treat deadlines as binding after user confirmation.
- SPEC-014 templates may bind `{{deadline.dueAt}}` or calculator outputs only from persisted/reviewed computed values or explicit user-selected compute results.
- Imported UYAP/UETS/AI-suggested deadlines continue to start as `needs_review`.

## 7. Validation Rules & Invariants

1. No LLM computes a date or amount.
2. Every result includes basis citation, rule version, derivation steps, warnings, and review requirement.
3. Compute and persist are separate operations.
4. Persisted computed deadlines are `needs_review`, never `confirmed`.
5. Old legal rules are retained with `effective_from/effective_to`.
6. Out-of-range or ambiguous rule selection refuses rather than guesses.
7. Final deadline result is not directly editable; structured assumptions are editable with audit.
8. Money uses bigint kuruş and versioned rate/tariff records.
9. Global legal rule/tariff tables are write-restricted and audited even if they are not tenant-scoped.

## 8. Acceptance Criteria

Deadline v0:

1. `deadline.compute` selects the correct rule version by trigger date.
2. CMK istinaf/temyiz old and new versions select differently before and after `2024-06-01`.
3. Trigger-day exclusion works for day-based tebliğ scenarios.
4. Weekend and official-holiday last-day rollover works.
5. HMK, İYUK, CMK, and İİK vacation policies are tested separately.
6. No matching effective rule returns a refusal/error, not a fallback date.
7. `deadline.createFromComputation` persists `needs_review` and stores rule version + steps.
8. Override actions require structured assumption changes, reason, legal basis, before/after due dates, and audit event.
9. Fixture suite starts with synthetic cases and must reach 20-50 lawyer-approved scenarios before production use.

Later money calculators:

1. Faiz calculation splits periods at rate changes and records rate versions.
2. Harç, gider avansı, and AAÜT select tariff versions by relevant date.
3. All calculator outputs carry basis and derivation steps.

## 9. Open Questions

- Official-source validation for every seeded deadline rule.
- Exact adli tatil/çalışmaya ara verme edge cases for each jurisdiction and procedure.
- ~~Annual holiday calendar maintenance process.~~ **Resolved:** iCal sync via Graphile Worker fetches Google Calendar `tr.turkish#holiday` feed weekly; static seed remains as dev/offline fallback.
- Money calculator details: day-count basis, partial-payment allocation order, tariff source ingestion, and update ownership.
- Admin UI rollout sequence after backend rules are fixture-tested.

## 10. Implementation Status

**Deadline v0 — implemented:**
- 15 versioned legal deadline rules seeded (HMK, CMK, İYUK, İİK) with `requires_lawyer_review=true`
- Pure date-math engine: trigger-day exclusion, weekend/holiday rollover, judicial vacation policies (HMK/İYUK/CMK/İİK extensions)
- API routes: `deadline.compute`, `deadline.createFromComputation`, `deadline.override`, `legalRule.list`, `holiday.list`
- Minimal UI compute panel with jurisdiction/rule selection and persist-as-needs-review
- 19 engine tests + 14 contract schema tests
- Turkish official holidays 2025-2026 seeded (36 entries: fixed, religious per Diyanet, judicial vacation markers)
- iCal-based holiday sync via Graphile Worker (`holiday_sync` system-level job, weekly scheduling, `POST /api/holiday.sync` manual trigger, pure iCal parser with 10 tests)

**Remaining production gates:**
- 20-50 lawyer-approved fixture scenarios for production use
- Official-source validation for every seeded rule
- İYUK administrative-justice fixture set covering İYUK m.8 start rule, 60/30-day filing periods, İYUK 10/11 flows, implied rejection, special-law overrides, and stay-of-execution request scenarios
- Money calculators (faiz, harç, gider avansı, AAÜT)
- Admin UI for rule/tariff/calendar management
