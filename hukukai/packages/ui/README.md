# `@hukukai/ui`

> Implements: [plan.md §3 Tech stack (Shared UI)](../../plan.md#3-tech-stack-pinned-intentions)
>
> Task tracker: [todos.html](../../todos.html) — Sprint 4 (UI screens)

## Why this exists

Lawyer-facing UI primitives, reused across every screen so the product feels like one
coherent tool, not a collection of pages. Themeable via design tokens.

## Design direction

Ink-on-paper, calm, trustworthy — built for long working sessions. A single restrained
accent (seal red) is reserved for important status (deadlines, rejected AI claims),
never decoration. Citations use a serif face because they are "the record".

## Files

- `src/tokens.ts` — the **only** place theme hexes/spacing/type live. DRY.
- `src/Button.tsx` — variant-driven button.
- `src/Status.tsx` — `StatusBadge` (connection state) + `CitationChip` (confidence-colored).
- `src/index.ts` — barrel.

## Rules

- Never hard-code a color/spacing value in a component — import from `tokens`.
- Labels are active-voice and consistent through a flow ("Kaydet" → toast "Kaydedildi").
- Quality floor: keyboard focus visible, reduced-motion respected, responsive.
