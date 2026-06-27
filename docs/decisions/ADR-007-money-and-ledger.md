# ADR-007: Money & Ledger Model

**Status:** Accepted (baseline). Implements `system-architecture.md` D7 / Layer 1.
**Related:** Layer 4 domain (FeeItem/Expense now; EnforcementFile/Collection later).

## Context

Even though icra takibi is secondary, money appears on day one in dava yönetimi: vekalet ücreti, masraf avansı, harç/gider, müvekkil cari hesap. And the icra phase is fundamentally about **amounts that accrue over time** (principal + faiz + masraf, reduced by partial tahsilat). Representing money as floating-point — as the earlier scaffold did (`principalAmountTRY: number`) — produces rounding errors that are unacceptable in a system that tracks what a client owes or is owed. The representation must be decided **now** so the dava-side finance is correct and the icra-side is additive.

## Decision

1. **Amounts are integers in minor units (kuruş).** Store as `bigint` (kuruş), never float/double. 1 TL = 100 kuruş. A typed `Money { amountMinor: bigint; currency: 'TRY' }` value object wraps all amounts; currency is explicit (TRY now, room for others).

2. **Rates and percentages are `numeric`** (arbitrary precision decimal), not float — interest rates, KDV, allocation ratios.

3. **Amounts that change over time are an append-only ledger, not a mutable balance.** A balance is **derived** by summing ledger entries, never stored-and-edited. Ledger entry: `(id, tenant_id, account_ref, entry_type, amount_minor, currency, occurred_at, value_date, source_ref, memo, created_by, reversal_of?)`. Corrections are **reversing entries**, never updates/deletes — this preserves an auditable financial history (and aligns with the append-only audit principle).

4. **Rounding is explicit and centralized.** A single rounding policy (round-half-up to the kuruş, documented) is applied at defined points (e.g., interest computation), never implicitly. Interest/allocation calculations are pure functions with unit tests covering rounding edge cases.

5. **Calculations are deterministic and tested.** Faiz (yasal / avans / temerrüt), masraf accrual, partial-payment allocation (which debt component a tahsilat reduces first), and running balances are pure, versioned functions with fixtures. Interest *parameters* (rates, basis, start date, type) are data on the file; the engine is code.

6. **Domain shape.**
   - **Now (dava):** `FeeItem` (vekalet ücreti), `Expense` (masraf/gider), `TimeEntry` (optional billable), `ClientAccount` (cari) — all post entries to the ledger.
   - **Later (icra, dormant in schema):** `EnforcementFile` carries `principalMinor` + interest parameters; `Collection`/tahsilat and faiz/masraf accrual post ledger entries. No remodel needed when icra activates.

7. **No money in floats anywhere** — not in API contracts, not in the DB, not in computed fields. Serialization uses integer minor units (or a string-decimal at the API edge), never JS `number` for amounts.

## Rationale

Integer-minor-units is the universal correct representation for money; floats accumulate error and are indefensible in a system clients audit. An append-only ledger with derived balances gives a tamper-evident financial history, makes corrections explicit (reversals), and is exactly the structure icra needs (a debt is the running sum of principal/faiz/masraf minus tahsilat). Deciding this now means the dava-side finance is correct from the first commit and the icra-side is additive rather than a painful migration.

## Alternatives considered

- **Float/double TRY** — rejected: rounding errors; unacceptable for owed amounts.
- **Decimal/numeric for amounts** — viable and exact, but mixing money math in SQL `numeric` invites accidental float casts in app code; the integer-minor-units value object is harder to misuse. (We still use `numeric` for *rates*.)
- **Mutable stored balances** — rejected: loses history, hard to audit, fragile under concurrent updates; derived-from-ledger is safer.
- **Defer money modeling until icra** — rejected: dava already has fees/expenses; deferring guarantees a later migration and tempts a float shortcut now.

## Consequences

- All API contracts and domain types use `Money`/minor-units; the earlier `principalAmountTRY: number` is replaced.
- Balances are computed (possibly via materialized views for performance) — never written directly.
- Financial reports (collections, outstanding, client statements) read the ledger.
- Interest/allocation engines need a test suite with Turkish legal interest scenarios; this is where icra correctness will live.

## Open questions

- Exact partial-payment allocation order (faiz→masraf→principal vs. statutory order) — legal input needed before icra activation.
- Whether to adopt a formal double-entry (debit/credit) ledger or a simpler signed-entry ledger for MVP — start signed-entry, keep double-entry open.
- Performance approach for large ledgers (snapshot/checkpoint balances) — defer until volume warrants.
