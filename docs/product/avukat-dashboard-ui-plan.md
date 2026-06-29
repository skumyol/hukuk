# Avukat Dashboard UI Plan

**Status:** product UI plan.  
**Pairs with:** `DESIGN.md`, SPEC-018 (`docs/specs/018-avukat-dashboard-ui.md`).  
**Audience:** product, design, avukat reviewers, and frontend developers.

## Goal

The avukat dashboard is the first working surface after login. It must answer one question immediately:

> Bugün hangi dosya, süre, duruşma, belge veya UYAP işi risk yaratıyor?

This is not a landing page and not an AI chat page. It is a legal operations dashboard for a Turkish law office.

## Design Intent

Use the design language from `DESIGN.md`: warm paper canvas, dense tables, white panels, thin borders, compact status badges, and explicit legal states.

The dashboard should feel like a calm control desk:

- Dava-first.
- Deadline-risk-first.
- Source/confirmation visible.
- AI supportive, not dominant.
- UYAP actions explicit and auditable.

## Main Navigation

Left app navigation:

1. Operasyon Paneli
2. Davalar
3. Süreler
4. Duruşmalar
5. Belgeler
6. UYAP İşleri
7. AI Çalışma Alanı
8. Raporlar
9. Ayarlar

Top bar:

- Tenant/büro name.
- Global search: matter, client, court file, document.
- Notification bell.
- Native helper status.
- User menu.

## Screen 1 — Operasyon Paneli

Purpose: daily command center.

First viewport:

- Açık dava count.
- Bugünkü duruşma count.
- Riskli süre count.
- Onay bekleyen UYAP işi count.
- Work queue table.

Panels:

- **Öncelikli işler:** legal-risk sorted list.
- **Yaklaşan süreler:** T-7/T-3/T-1/today grouped view.
- **Bugünkü duruşmalar:** time, court, matter, assigned avukat.
- **UYAP bekleyen işler:** awaiting_user and failed/retryable jobs.
- **AI kontrol:** latest rejected/warning AI runs, missing-doc suggestions.

Rules:

- No hero section.
- No marketing copy.
- No generic AI chat box as the main surface.
- Every item links to a matter, document, deadline, or job.

## Screen 2 — Davalar

Purpose: scan and filter all case work.

Default view: dense table.

Columns:

- Dosya / Matter title.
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

Filters:

- Durum.
- Avukat.
- Mahkeme.
- Risk.
- Süre durumu.
- UYAP sync state.
- Text search.

Row behavior:

- Click row opens Dava Çalışma Alanı.
- Risk badges are visible in table.
- Other-tenant or unauthorized data must not appear.

## Screen 3 — Dava Çalışma Alanı

Purpose: one matter’s complete work surface.

Header:

- Matter title.
- Müvekkil.
- Mahkeme / daire.
- Esas no.
- Owner.
- Status.
- Risk badge.

Tabs:

1. Özet
2. Belgeler
3. Süreler
4. Duruşmalar
5. Görevler
6. Notlar
7. Finans
8. AI
9. Denetim

Right panel on wide screens:

- Current risk.
- Next deadline.
- UYAP status.
- AI assistant with citations.

Important rule:

AI suggestions, UYAP data, and UETS data must remain visually distinct from confirmed lawyer-entered facts.

## Screen 4 — Süreler

Purpose: prevent missed deadlines.

Views:

- Table.
- Calendar.
- Risk grouped list.

Columns:

- Label.
- Matter.
- Due date/time.
- Source: manual / UYAP / UETS / AI.
- Confirmation: confirmed / needs_review.
- Basis.
- Assigned person.
- Status.

Actions:

- Confirm.
- Complete.
- Recalculate.
- Show calculation steps.
- Open source document.

Risk states:

- Today.
- T-1.
- T-3.
- T-7.
- Overdue.
- Needs review.

## Screen 5 — Duruşmalar

Purpose: daily and weekly hearing preparation.

Views:

- Today.
- Week.
- Calendar.
- Table.

Columns:

- Time.
- Matter.
- Court.
- Location / e-duruşma.
- Assigned avukat.
- Preparation status.
- Related tasks/documents.

Actions:

- Mark outcome.
- Add interim decision.
- Create task.
- Add deadline from ara karar.

## Screen 6 — Belgeler

Purpose: document work and source verification.

Main layout:

- Left: document list / filters.
- Center: viewer.
- Right: metadata, OCR confidence, citations, AI notes.

Document list filters:

- Source: upload / UYAP / UETS / generated.
- Status: processing / ready / needs_review / failed.
- Type: PDF / UDF / DOCX / scanned.
- OCR confidence.

Viewer behavior:

- Citation chips open exact page/snippet.
- Low-confidence OCR pages are flagged.
- Generated documents are versioned.

## Screen 7 — UYAP İşleri

Purpose: control UYAP-adjacent work safely.

Queues:

- Awaiting user confirmation.
- Running.
- Failed / retryable.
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

Confirmation modal must show:

- What action will happen.
- Which matter/document is affected.
- Whether it writes to UYAP.
- Who confirms.
- Audit consequence.

## Screen 8 — AI Çalışma Alanı

Purpose: sourced legal assistance inside matter context.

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

Rules:

- No zero-citation answer is treated as answered.
- Low confidence produces warning or refusal.
- Private-data routing must respect SPEC-004.

## Screen 9 — Raporlar

Purpose: bureau-level operational insight.

Initial reports:

- Deadline risk.
- Hearing load.
- Staff workload.
- Matter status.
- UYAP job history.
- Document processing failures.
- Basic finance summary.

## Screen 10 — Ayarlar

Sections:

- Users and roles.
- Tenant profile.
- Notification preferences.
- Calendar feed.
- Helper pairing.
- Data export / deletion requests.
- AI provider and processing-basis settings.
- Audit logs.

## Required States Per Screen

Each screen must handle:

- Loading.
- Empty.
- Permission denied.
- Needs review.
- Failed/retryable.
- Helper unavailable.
- API unavailable.
- Partial data / low confidence.

## MVP Screen Priority

1. Operasyon Paneli.
2. Davalar.
3. Dava Çalışma Alanı.
4. Süreler.
5. Belgeler.
6. UYAP İşleri.
7. AI panel inside matter workspace.
8. Duruşmalar.
9. Ayarlar.
10. Raporlar.

## Open Product Questions

- Which dashboard metrics matter most to the first pilot avukat?
- Should small offices see all staff workload by default, or only assigned work?
- Which AI modes should appear first: QA, missing-doc check, or drafting?
- How prominent should finance be during dava-first MVP?
- Which screen should be the default landing after login for a solo avukat vs. a larger bureau?
