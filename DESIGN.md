# HukukAI Design Principles

> Digital dava dosyası: a Turkish legal operations desk with court-file structure, visible proof, and a restrained official stamp language.

**Theme:** light, professional, document-centered.

HukukAI should feel like a serious legal workbench, not a consumer chatbot and not a marketing SaaS landing page. The product is a web-first practice ERP for Turkish lawyers: dava lists, deadlines, hearings, documents, UYAP jobs, AI citations, and audit trails. The visual system should be quiet enough for long working sessions and structured enough that risk, source, and confirmation state are immediately visible.

The interface language is **dava dosyası + ledger + official stamp**: a quiet paper field, white work surfaces, dense tables, thin dividers, compact status badges, document snippets, and a distinctive procedural-state rail. AI is a panel inside the legal workflow, never the whole product surface. Authority comes from source links, verification states, and auditability, not from animation or saturated color.

## Design Method

Every new screen starts from the subject:

- **Audience:** Turkish avukat, katip, stajyer, and office admin working under deadline pressure.
- **Single job:** make the next legally risky action visible and auditable.
- **Primary artifact:** the dava dosyası: court file number, matter, deadline, document, source, confirmation, audit trail.

Do not invent visual devices because they look modern. A divider, rail, stamp, badge, tab, table column, or motion cue must encode something true: risk, source, confirmation, workflow stage, or audit consequence.

Before implementing a screen, write a compact plan:

1. What must the avukat decide on this screen?
2. Which source proves it?
3. Which state is not yet confirmed?
4. What is the next irreversible or UYAP-affecting action?
5. What visual device exposes that state without extra explanation?

If the answer is "show a generic card grid" or "open with AI chat," revise the screen.

## Product Personality

- **Serious:** this product handles legal deadlines, client data, and UYAP actions. Avoid playful or decorative UI.
- **Dense but readable:** lawyers scan lists all day. Tables, filters, status columns, and compact side panels are first-class.
- **Source-first:** documents, page numbers, citations, and legal basis should be visible in context.
- **Human-confirmed:** UYAP/UETS/AI-created facts use `needs_review` states until an avukat confirms.
- **Dava-first:** first screens prioritize matters, hearings, deadlines, documents, and work queue. Icra is secondary/dormant until explicitly activated.
- **AI as assistant:** AI appears as a citable, verified assistant inside a matter/document workspace.

## Visual Direction

Use a restrained legal-office palette with one memorable system gesture:

- Warm gray paper canvas, not cream-heavy editorial beige.
- White work surfaces with hairline dividers.
- Official ink blue for navigation, selected rows, and primary commands.
- Docket burgundy for the left-side **state rail** and high-risk procedural markers.
- Muted graphite for metadata.
- Red/warning/green only for semantic status.
- Minimal shadows; no floating glossy cards.

### Signature Element: Docket Rail

The distinctive HukukAI element is a narrow vertical **docket rail** inspired by court-file folders, filing tabs, and official stamp marks. It appears on rows, matter headers, deadline cards, UYAP jobs, and AI verification blocks.

Rules:

- Neutral rail: thin graphite or border color.
- `needs_review`: amber rail.
- High legal risk / overdue / rejected claim: docket burgundy or danger red.
- Confirmed / verified: short green confirmation tick or segment, not a full green card.
- Never use the rail as decoration. It must always mean state.

This is the main aesthetic risk: the UI borrows from physical legal filing and official procedural marks without becoming nostalgic or ornamental. Everything around it stays quiet.

Avoid dark dashboards, neon AI styling, purple gradients, decorative blobs, oversized hero sections, chat-first layouts, and generic warm-cream/terracotta editorial styling.

## Tokens - Colors

| Name | Value | Token | Role |
|------|-------|-------|------|
| Surface | `#F8F7F3` | `--color-surface` | Page background; warm paper canvas |
| Raised | `#FFFFFF` | `--color-raised` | Panels, tables, cards, modals |
| Ink | `#191A1F` | `--color-ink` | Primary text |
| Muted | `#646B76` | `--color-muted` | Secondary text, helper labels |
| Border | `#DFDED8` | `--color-border` | Hairline panel/table dividers |
| Official Ink | `#12324A` | `--color-primary` | Primary actions, active nav, selected rows |
| Official Ink Hover | `#0C2438` | `--color-primary-hover` | Primary action hover |
| Docket Burgundy | `#7C2633` | `--color-docket` | Procedural rail, high-risk markers, official stamp accents |
| Manila Tab | `#D9C9A5` | `--color-manila-tab` | File-tab accents, selected secondary tabs, not broad backgrounds |
| Focus Blue | `#2A6F97` | `--color-focus` | Keyboard focus ring and active form focus |
| Danger | `#A61B1B` | `--color-danger` | Missed deadline, rejected AI claim, destructive action |
| Warning | `#A15C07` | `--color-warning` | At-risk deadline, needs review, low confidence |
| Success | `#1F7A4D` | `--color-success` | Confirmed, synced, verified |
| Info Wash | `#EEF5F9` | `--color-info-wash` | Low-emphasis informational surface |
| Warning Wash | `#FFF2D8` | `--color-warning-wash` | Needs-review background |
| Danger Wash | `#FDE8E8` | `--color-danger-wash` | Critical warning background |
| Success Wash | `#E6F3ED` | `--color-success-wash` | Verified/confirmed background |

## Tokens - Typography

Use reliable fonts, but give the product a legal-document voice. Do not use trendy display typography across dense operational screens.

### UI Sans — Work Surface

- **Font:** IBM Plex Sans, Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif.
- **Weights:** 400 regular, 500 medium, 600 semibold.
- **Role:** body, labels, tables, buttons, navigation, metadata.

### Legal Serif — Document Voice

- **Font:** Source Serif 4, Georgia, "Times New Roman", serif.
- **Weights:** 400 regular, 600 semibold.
- **Role:** citation snippets, quoted source text, document excerpts, and occasional matter-level page titles.
- **Rule:** never use serif for dense table labels or primary navigation.

### Utility Mono — File Numbers and Evidence

- **Font:** IBM Plex Mono, ui-monospace, SFMono-Regular, Menlo, Consolas, monospace.
- **Weights:** 400 regular, 500 medium.
- **Role:** esas no, document hash, job id, audit id, timestamps, UYAP job references.
- **Rule:** mono is for verifiable identifiers, not decoration.

### Type Scale

| Role | Size | Line Height | Weight | Use |
|------|------|-------------|--------|-----|
| Caption | 12px | 1.35 | 400/500 | metadata, timestamps, source labels |
| Table | 13px | 1.35 | 400/500 | dense rows, tags, compact controls |
| Body | 14px | 1.45 | 400 | normal UI text |
| Body Large | 16px | 1.5 | 400 | empty states, readable paragraphs |
| Section Title | 18px | 1.25 | 600 | panel headers |
| Page Title | 24px | 1.2 | 600 | page-level titles |
| Matter Title | 26px | 1.15 | 400 serif or 600 sans | matter workspace title only |
| Dashboard Metric | 28px | 1.1 | 600 | high-level numbers only |

No viewport-scaled font sizes. No negative letter spacing.

## Tokens - Spacing & Shape

**Base unit:** 4px  
**Density:** compact/comfortable hybrid. Operational screens should prioritize scan speed.

| Name | Value | Token |
|------|-------|-------|
| 4 | 4px | `--spacing-4` |
| 8 | 8px | `--spacing-8` |
| 12 | 12px | `--spacing-12` |
| 16 | 16px | `--spacing-16` |
| 20 | 20px | `--spacing-20` |
| 24 | 24px | `--spacing-24` |
| 32 | 32px | `--spacing-32` |
| 40 | 40px | `--spacing-40` |
| 48 | 48px | `--spacing-48` |

### Radii

| Element | Value |
|---------|-------|
| Small controls, badges | 4px |
| Panels, cards, buttons | 6-8px |
| Modals | 8px |
| Full pills | 9999px |

Do not use large rounded cards. Cards stay at 8px or less unless a component has a specific reason.

### Borders & Shadows

- Default border: `1px solid var(--color-border)`.
- Default shadow: none.
- Use subtle shadow only for modals/popovers: `0 8px 24px rgba(25, 26, 31, 0.08)`.
- Prefer borders, table rules, spacing, and hierarchy over elevation.

## Layout Principles

### App Shell

- Left navigation for primary work areas: Dashboard, Davalar, Süreler, Belgeler, UYAP İşleri, Raporlar, Ayarlar.
- Top bar for tenant/user context, search, notifications, helper status.
- Main content area uses constrained but wide operational layouts, typically `max-width: 1280-1440px`.
- Detail screens can use full width when a document viewer or split workspace needs it.

### Structural Language

- Use the docket rail for procedural state.
- Use tabs only for real workspace partitions.
- Use table columns when comparison matters.
- Use side panels for evidence, confirmation, and AI, not for marketing descriptions.
- Use numbering only when order matters legally or procedurally, such as calculation steps or audit sequence.
- Use stamps/badges only for state: `needs_review`, `confirmed`, `uyap`, `ai_suggested`, `rejected`, `filed`.

### Primary Screens

1. **Operasyon Paneli**
   - Metrics: açık dava, bugünkü duruşma, riskli süre, onay bekleyen UYAP işi.
   - Work queue prioritized by legal risk.
   - No marketing hero. First viewport is the working dashboard.

2. **Dava Listesi**
   - Dense table with filters.
   - Columns: dosya, müvekkil, mahkeme, esas no, sorumlu avukat, sonraki duruşma, en yakın süre, risk, UYAP durumu.
   - Row status must be scannable without opening details.

3. **Dava Çalışma Alanı**
   - Header: matter title, court file, client, owner, status.
   - Tabs: Özet, Belgeler, Süreler, Duruşmalar, Görevler, Notlar, Finans, AI.
   - Right-side risk/AI panel may appear on wide screens.
   - AI answers cite source document/page and verification status.

4. **Belge Görüntüleyici**
   - PDF/UDF rendering is central.
   - Citation chips deep-link to page/snippet.
   - Low OCR confidence and source uncertainty are visible.
   - Avoid decorative preview frames; the document is the work surface.

5. **UYAP İşleri**
   - Queue states: awaiting_user, running, failed, succeeded.
   - Confirmation dialog must show action summary, file/matter, cost/fee if any, and audit consequence.
   - No UYAP-affecting action is hidden behind a generic button.

6. **Süreler**
   - Table + calendar views.
   - Show source: manual, UYAP, UETS, AI.
   - Show confirmation: confirmed, needs_review.
   - Show basis and calculation steps where deterministic engine is used.

## Components

### Buttons

Use icon buttons where the action is common and unambiguous. Use text buttons for commands that need legal clarity.

- **Primary Button:** deep blue fill, white text, 6px radius, medium weight.
- **Secondary Button:** white fill, border, ink text.
- **Danger Button:** danger text/border or fill only for irreversible/destructive actions.
- **Confirmation Button:** explicit verb, e.g. `UYAP gönderimini onayla`, not generic `Tamam`.

### Badges

Badges represent state, not decoration.

- `confirmed`: green/success.
- `needs_review`: warning.
- `rejected`: danger.
- `running`: info/neutral.
- `failed`: danger.
- `manual`, `uyap`, `uets`, `ai_suggested`: compact source badges.

### Docket Rail

Role: procedural state marker attached to a row, panel, or result.

- Width: 3px on tables/lists; 4px on detail headers.
- Position: left edge of the row/panel, aligned to the content block.
- Shape: square ends; no rounded pill rail.
- Color: semantic only.
- Interaction: hover may strengthen opacity, but the state label must remain visible in text.

### Tables

- 13px row text.
- Sticky header for long lists.
- Row height around 40-48px.
- Inline status badges.
- Filters above the table, not hidden in a modal.
- Empty states should be brief and action-oriented.

### AI Answer Panel

- Header shows mode, provider class, and verification state.
- Answer text is secondary to citations.
- Citation chips include document name + page.
- Claims with warnings must be visibly separated.
- Refusals should explain missing evidence and suggest next actions.
- Do not show unsourced AI output as final legal fact.

### Citation Chip

Role: source anchor.

- Compact pill or inline chip.
- Shows document short name and page.
- Green/verified, warning/partial, danger/rejected.
- Opens viewer at exact page/snippet.

### Confirmation Modal

Used for UYAP-affecting actions, deletion, export, role changes, and other sensitive transitions.

Required content:

- What will happen.
- Which matter/client/document is affected.
- Who is acting.
- Whether it writes to UYAP or only to HukukAI.
- Audit/event consequence.
- Primary button with explicit legal action.

## States

Every major surface must handle:

- Loading.
- Empty.
- Permission denied.
- Needs review.
- Partial / low confidence.
- Failed but retryable.
- Failed final.
- Offline/helper unavailable.
- Data hidden by role.

Do not use a generic spinner forever. Long-running UYAP/OCR/AI work must show job status.

## Do's

- Build the actual work surface as the first screen.
- Keep information dense but structured.
- Use source, status, and confirmation state as visible UI primitives.
- Use the docket rail as the signature state marker where it helps scanning.
- Use Turkish labels and legal terms consistently.
- Prefer tables, tabs, split panes, and side panels over marketing cards.
- Use hairline borders and compact spacing for hierarchy.
- Make the next legal action explicit.
- Keep AI visibly subordinate to verified sources.

## Don'ts

- Do not build a landing page as the main app screen.
- Do not make AI chat the primary navigation model.
- Do not use purple/blue gradients, glowing AI effects, or decorative background blobs.
- Do not use large rounded cards or card-in-card layouts.
- Do not hide legal risk in hover-only UI.
- Do not show UYAP or deadline actions without clear confirmation state.
- Do not use color only; pair color with text/state labels.
- Do not overuse serif typography in operational UI.
- Do not use visual signatures without meaning; no decorative rails, stamps, numbers, or seals.

## Implementation Notes

- `hukukai/packages/ui/src/tokens.ts` should implement these tokens.
- `hukukai/packages/ui` owns primitives: buttons, badges, status chips, tabs, table primitives, citation chips, modals.
- `hukukai/apps/web` owns product layouts and screens.
- Any screen implementation should reference this file plus the relevant spec.

## Quick Component Prompt Guide

**Legal Operations Dashboard:** warm off-white canvas, left nav, white bordered metric panels, dense work queue table, status badges for risk and UYAP confirmation, no hero copy.

**Matter Workspace:** page header with matter/court metadata, tabs for legal workflow, center document/timeline area, right AI/risk panel, citation chips opening source viewer.

**UYAP Confirmation Modal:** compact white modal, warning badge, explicit action summary, affected matter/document, audit note, primary button with exact action label.
