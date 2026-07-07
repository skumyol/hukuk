# SPEC-018: Avukat Dashboard UI

**Status:** draft  
**Implements:** DESIGN.md, `system-architecture.md` D19/D26/D27/D29, product plan `docs/product/avukat-dashboard-ui-plan.md`  
**Depends on:** SPEC-002 (dava core API), SPEC-003 (UYAP helper), SPEC-004 (AI), SPEC-009 (notifications/calendar), SPEC-010 (viewer/realtime), SPEC-013 (deadline engine), SPEC-014 (templates)

## 1. Purpose

Defines the avukat-facing web UI screens, route structure, layout rules, data dependencies, interaction states, and acceptance criteria. This spec turns the design principles in `DESIGN.md` and the product plan into buildable frontend work.

## 2. Scope

- **In scope:** app shell, dashboard, matters list, matter workspace, deadlines, hearings, documents/viewer, UYAP jobs, AI workspace panel, reports, settings, screen states.
- **Out of scope:** marketing site, public pages, native mobile apps, full visual mockups, legal content of calculators/templates.

## 3. Route map

```ts
type WebRoute =
  | "/"
  | "/davalar"
  | "/davalar/[matterId]"
  | "/davalar/[matterId]/belgeler"
  | "/davalar/[matterId]/sureler"
  | "/davalar/[matterId]/durusmalar"
  | "/davalar/[matterId]/gorevler"
  | "/davalar/[matterId]/notlar"
  | "/davalar/[matterId]/finans"
  | "/davalar/[matterId]/ai"
  | "/sureler"
  | "/durusmalar"
  | "/belgeler"
  | "/uyap-isleri"
  | "/ai"
  | "/raporlar"
  | "/ayarlar";
```

`/` is the authenticated **Operasyon Paneli**, not a landing page.

## 4. App shell

### 4.1 Left navigation

Items:

- Operasyon Paneli
- Davalar
- Süreler
- Duruşmalar
- Belgeler
- UYAP İşleri
- AI Çalışma Alanı
- Raporlar
- Ayarlar

### 4.2 Top bar

Contains:

- Tenant/büro name.
- Global search.
- Notification indicator.
- Native helper status.
- User menu.

Rules:

- The shell is authenticated.
- No tenant data renders before auth/session is resolved.
- Helper status is informational; helper unavailable must not break non-helper screens.

## 5. Screen contracts

### 5.1 Operasyon Paneli (`/`)

Purpose: daily legal operations command center.

Data dependencies:

- `dashboard.summary` from SPEC-002.
- Deadline alert counts from SPEC-009/SPEC-013.
- UYAP job counts from SPEC-003/SPEC-008.
- AI warning/rejected run counts from SPEC-004/SPEC-017.

Required widgets:

- Açık dava.
- Bugünkü duruşma.
- Riskli süre.
- Onay bekleyen UYAP işi.
- Öncelikli işler table.
- Yaklaşan süreler.
- Bugünkü duruşmalar.
- UYAP bekleyen işler.

Acceptance:

- First viewport contains operational data, not a hero.
- Every work-queue item links to a matter, deadline, document, or job.
- Risk and confirmation state are visible without opening a detail view.

### 5.2 Davalar (`/davalar`)

Purpose: scan, filter, and open matters.

Required table columns:

- Dosya.
- Müvekkil.
- Mahkeme.
- Esas no.
- Sorumlu avukat.
- Durum.
- Sonraki duruşma.
- En yakın süre.
- Risk.
- UYAP durumu.
- Son işlem.

Required filters:

- Durum.
- Avukat.
- Mahkeme.
- Risk.
- Süre durumu.
- UYAP state.
- Text search.

Acceptance:

- Table is dense and readable at desktop widths.
- Unauthorized or other-tenant data never appears.
- Empty state offers create/import actions only if the user has permission.

### 5.3 Dava Çalışma Alanı (`/davalar/[matterId]`)

Purpose: complete workspace for one matter.

Header shows:

- Matter title.
- Müvekkil.
- Mahkeme/daire.
- Esas no.
- Owner.
- Status.
- Risk badge.

Tabs:

- Özet.
- Belgeler.
- Süreler.
- Duruşmalar.
- Görevler.
- Notlar.
- Finans.
- AI.
- Denetim.

Wide-screen layout:

- Main workspace in center.
- Right side panel for risk, next deadline, UYAP status, and AI/citations.

Acceptance:

- UYAP/UETS/AI-suggested legal facts are visually distinct from confirmed facts.
- AI answers in the workspace show citations and verification state.
- Matter header remains visible or quickly recoverable during deep work.

### 5.4 Süreler (`/sureler` and matter tab)

Purpose: prevent missed deadlines.

Required views:

- Table.
- Calendar.
- Risk grouped list.

Columns:

- Label.
- Matter.
- Due date/time.
- Source.
- Confirmation.
- Basis.
- Assigned person.
- Status.

Actions:

- Confirm.
- Complete.
- Recalculate.
- Show calculation steps.
- Open source document.

Acceptance:

- `needs_review` deadlines are visually distinct.
- Overdue/today/T-1/T-3/T-7 states are visible.
- Computed deadlines show basis and derivation when SPEC-013 is implemented.

### 5.5 Duruşmalar (`/durusmalar` and matter tab)

Purpose: prepare hearings.

Required views:

- Today.
- Week.
- Calendar.
- Table.

Columns:

- Time.
- Matter.
- Court.
- Location/e-duruşma.
- Assigned avukat.
- Preparation status.
- Related tasks/documents.

Acceptance:

- Today’s hearings are visible on the dashboard and this screen.
- Hearing outcome can create interim decisions/tasks/deadlines when API support exists.

### 5.6 Belgeler (`/belgeler` and matter tab)

Purpose: document work and source verification.

Layout:

- Left: document list and filters.
- Center: viewer.
- Right: metadata, OCR confidence, citations, AI notes.

Filters:

- Source.
- Status.
- Type.
- OCR confidence.

Acceptance:

- Citation chips open the viewer at exact page/snippet.
- Low-confidence OCR pages are visible.
- Failed/processing document states are not hidden.

### 5.7 UYAP İşleri (`/uyap-isleri`)

Purpose: control UYAP-adjacent work safely.

Queues:

- Awaiting user confirmation.
- Running.
- Failed/retryable.
- Succeeded.

Columns:

- Job kind.
- Matter.
- Summary.
- Created by.
- Status.
- Attempts.
- Last error.
- Artifact/receipt.

Sync review panel (implemented):

- Displays pending UYAP sync reviews (`UyapSyncReview[]`) with `pending_review` status.
- Each review card is expandable, showing a diff table: field, UYAP value, local value, action (`add`/`update`/`noop`).
- Approve button applies the UYAP values to the local matter; Reject button discards the review.
- Reviews with zero diffs are auto-applied (status `auto_applied`).

Acceptance:

- Any UYAP-affecting job requires explicit confirmation UI.
- Confirmation modal names the action, matter, document, actor, and audit consequence.
- Helper unavailable state is clear and non-catastrophic.
- Sync review diffs are visible before any local data is modified.

### 5.8 AI Çalışma Alanı (`/ai` and matter side panel)

Purpose: sourced legal assistance.

Modes:

- Soru-cevap.
- Eksik belge kontrolü.
- Dilekçe taslağı.
- İçtihat/mevzuat araştırması.

Answer layout:

- Verification badge.
- Answer.
- Citations.
- Claim warnings.
- Provider/data posture notice when relevant.

Acceptance:

- Zero-citation private matter answer cannot be shown as answered.
- Low-confidence output shows warning or refusal.
- Citation chip opens source viewer.
- Private-data external processing notice reflects SPEC-004 provenance.

### 5.9 Raporlar (`/raporlar`)

Initial reports:

- Deadline risk.
- Hearing load.
- Staff workload.
- Matter status.
- UYAP job history.
- Document processing failures.
- Basic finance summary.

Acceptance:

- Reports are tenant-scoped.
- Export actions are permission-gated and audited.

### 5.10 Ayarlar (`/ayarlar`)

Sections:

- Users and roles.
- Tenant profile.
- Notification preferences.
- Calendar feed.
- Helper pairing.
- Data export / deletion requests.
- AI provider and processing-basis settings.
- Audit logs.

Acceptance:

- Role-restricted settings are hidden or disabled for unauthorized users.
- Sensitive settings changes require confirmation and audit.

## 6. Required states

Every screen must implement:

- Loading.
- Empty.
- Permission denied.
- Needs review.
- Failed/retryable.
- API unavailable.
- Helper unavailable.
- Partial data / low confidence.

## 7. Visual rules

Apply `DESIGN.md`:

- Warm paper canvas.
- White panels.
- Hairline borders.
- Compact status badges.
- Dense tables.
- No marketing hero.
- No chat-first layout.
- No decorative AI gradients/glows.

## 8. Component ownership

Shared primitives live in `packages/ui`:

- Buttons.
- Badges.
- Tabs.
- Status chips.
- Citation chips.
- Table primitives.
- Confirmation modal.
- Empty/error states.

Screens live in `apps/web`.

## 9. Implementation order

1. App shell.
2. Operasyon Paneli scaffold using `dashboard.summary`.
3. Davalar table.
4. Dava Çalışma Alanı shell and tabs.
5. Süreler screen.
6. Belgeler viewer shell.
7. UYAP jobs screen.
8. AI panel inside matter workspace.
9. Duruşmalar.
10. Ayarlar.
11. Raporlar.

## 10. Acceptance criteria

1. `/` renders an authenticated operations dashboard, not a landing page.
2. The main nav exposes the required work areas.
3. Davalar table includes the required columns and filters.
4. Matter workspace includes the required tabs and visually distinguishes confirmed vs suggested facts.
5. Deadline views show source and confirmation state.
6. UYAP confirmation UI includes explicit action and audit consequence.
7. AI answers show verification and citations; low-confidence/refused states are visible.
8. Document citation chips open the viewer at source position once SPEC-010 is implemented.
9. Every screen has loading, empty, permission, and failure states.
10. UI uses tokens and patterns from `DESIGN.md`; no new palette or layout language is introduced without updating `DESIGN.md`.

## 11. Open questions

- Default landing screen for solo avukat vs. larger büro.
- Which dashboard metric set the first pilot wants.
- Whether finance appears as a first-class tab in MVP or remains minimal.
- Which AI mode appears first in the matter side panel.
- Whether reports need a dedicated spec after pilot feedback.
