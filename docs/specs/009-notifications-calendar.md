# SPEC-009: Notifications & Calendar

**Status:** draft
**Implements:** D24 (notifications), D25 (calendar), `system-architecture.md` Layers 3/4/10
**Depends on:** SPEC-001 (deadline, hearing, job, app_user), SPEC-008 (delivery via jobs)

## 1. Purpose

Defines the notification system (in-app + email + SMS) and calendar integration (iCal/ICS). A legal ERP's core value is *not missing a deadline or hearing* — this is launch-critical, not optional. A missed-deadline-because-no-alert is the worst failure mode.

## 2. Scope

- **In scope:** notification channels, the events that trigger them, alert/reminder rules, per-user preferences, digests, delivery via the job queue, and calendar feeds/export.
- **Out of scope:** the marketing/transactional email *content design*; push to native mobile (deferred with native apps).

## 3. Channels

- **In-app** — a `notification` table; unread badge; realtime via SSE (SPEC-010).
- **Email** — transactional, **EU-hosted provider** (e.g. an EU SMTP/Postmark/Resend-class service). KVKK: provider is a processor; minimal PII in emails.
- **SMS** — **Turkish gateway** (İleti Merkezi / Netgsm-class) for high-urgency alerts (imminent deadline, hearing tomorrow). SMS is opt-in per user/tenant (cost + consent).

## 4. Data model (additions to SPEC-001)

**`notification`**
- `id` PK · `tenant_id` · `user_id` FK→app_user · `kind text` *(deadline_due|hearing_soon|job_done|uyap_needs_confirm|...)* · `title text` · `body text` · `resource_type text` · `resource_id uuid` · `channels text[]` · `read_at timestamptz` · `created_at`
- `IX (tenant_id, user_id, read_at)`. RLS on.

**`notification_pref`**
- `id` PK · `tenant_id` · `user_id` · `kind text` · `in_app boolean default true` · `email boolean default true` · `sms boolean default false` · `digest text` *(off|daily|weekly)*
- `U (tenant_id, user_id, kind)`. RLS on.

**`calendar_token`**
- `id` PK · `tenant_id` · `user_id` · `token text` *(opaque, revocable)* · `created_at` · `revoked_at`
- `U (tenant_id, token)`. RLS on (token lookup for the feed bypasses session auth — see §7).

## 5. Trigger events → notifications

| Event | Default channels | Timing rule |
|-------|------------------|-------------|
| Deadline approaching | in-app + email (+SMS if enabled) | configurable windows, e.g. **T-7, T-3, T-1, T-0** before `due_at` |
| Deadline `needs_review` created (UYAP/UETS/AI) | in-app + email | on create — requires human confirmation |
| Hearing approaching | in-app + email (+SMS) | T-1 day, morning-of |
| UYAP/UETS job completed or failed | in-app | on job state change (SPEC-008) |
| UYAP job needs confirmation | in-app + email | on `awaiting_user` |
| Document processed / needs review | in-app | on completion (SPEC-005) |

Rules live as data (per-tenant overridable windows). Notifications are created and **delivered via the job queue** (SPEC-008) so retries/backoff apply to email/SMS sends.

## 6. Digests & preferences

- Per-user, per-kind preferences (`notification_pref`); a user can route a kind to any subset of channels or into a **daily/weekly digest** instead of immediate.
- A scheduled digest job aggregates the period's items into one email.
- Quiet hours (optional) suppress non-urgent SMS overnight.

## 7. Calendar (D25)

- **Subscription feed:** `GET /calendar/{token}.ics` returns the user's upcoming hearings + deadlines as iCal `VEVENT`s. The token (`calendar_token`) authenticates the feed (revocable, per-user) — this URL is added to Google/Outlook as a subscribed calendar and refreshes automatically. The endpoint is rate-limited and exposes **only** that user's tenant-scoped events.
- **Export:** `.ics` download for a single hearing/deadline or a matter's events.
- Events include title, time, location, and a deep link back into the app; reminders (`VALARM`) optional.
- **No write-back** from external calendars in MVP (one-way out).

## 8. Validation rules & invariants

1. A notification is only ever visible to its `user_id` within its tenant (RLS).
2. Deadline/hearing alerts fire per the configured windows; a confirmed deadline still alerts (confirmation ≠ done).
3. Email/SMS sends go through the job queue (retryable); a failed send is visible, not silent.
4. The calendar feed token is revocable and leaks no other user's/tenant's events.
5. SMS requires opt-in; no SMS without consent.
6. Notification creation and channel sends are audited where they touch external processors.

## 9. Acceptance criteria (testable)

1. A deadline at T-1 generates the configured notifications across the user's enabled channels.
2. Disabling email for a kind stops emails but keeps in-app.
3. A daily digest aggregates the day's items into one email.
4. The `.ics` feed for user A contains only A's tenant events; revoking the token breaks the feed.
5. A failed email send retries via the queue and surfaces as failed if exhausted.
6. SMS is never sent to a user/tenant that hasn't opted in.

## 10. Open questions

- Email provider (EU) + SMS gateway (TR) selection (ties to SPEC-007 secrets).
- Default deadline reminder windows (T-7/3/1/0 proposed) — confirm with a practicing avukat.
- Whether hearing reminders should also SMS by default (cost vs safety).
- Two-way calendar sync — deferred; evaluate post-MVP.
