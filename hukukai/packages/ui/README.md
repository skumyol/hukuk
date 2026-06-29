# `@hukukai/ui`

> Implements: root [DESIGN.md](../../../DESIGN.md), root [plan.md](../../../plan.md), and [system architecture Layer 9](../../../docs/architecture/system-architecture.md#layer-9--web-frontend)
>
> Task tracker: [todos.html](../../../todos.html)

## Why this exists

Lawyer-facing UI primitives, reused across every screen so the product feels like one
coherent tool, not a collection of pages. Themeable via design tokens.

## Design direction

Root [DESIGN.md](../../../DESIGN.md) is the source of truth. In short: legal operations
desk on warm paper — calm, dense, source-first, built for Turkish lawyers working under
deadline pressure. AI is a panel inside the legal workflow, not the whole product surface.

## Files

- `src/tokens.ts` — the **only** place theme hexes/spacing/type live. DRY.
- `src/Button.tsx` — variant-driven button.
- `src/Status.tsx` — `StatusBadge` (connection state) + `CitationChip` (confidence-colored).
- `src/index.ts` — barrel.

## Rules

- Never hard-code a color/spacing value in a component — import from `tokens`.
- Do not introduce tokens that conflict with root `DESIGN.md`.
- Labels are active-voice and consistent through a flow ("Kaydet" → toast "Kaydedildi").
- Quality floor: keyboard focus visible, reduced-motion respected, responsive.
