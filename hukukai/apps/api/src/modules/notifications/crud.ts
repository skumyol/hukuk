import type {
  CalendarFeedResponse,
  CalendarTokenCreateResponse,
  CalendarTokenRevokeResponse,
  NotificationListRequest,
  NotificationListResponse,
  NotificationMarkReadResponse,
  NotificationPrefGetResponse,
  NotificationPrefUpdateRequest,
  NotificationPrefUpdateResponse,
} from "@hukukai/contracts";
import type { Notification, NotificationKind, NotificationPref } from "@hukukai/domain";
import { and, asc, desc, eq, gte, isNull, lt, lte } from "drizzle-orm";
import { db, schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

const _NOTIFICATION_KINDS = new Set<NotificationKind>([
  "deadline_due",
  "hearing_soon",
  "job_done",
  "uyap_needs_confirm",
  "document_processed",
]);
const DIGEST_VALUES = new Set(["off", "daily", "weekly"]);
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

type ActorContext = {
  tenantId: string;
  userId: string;
};

type NotificationRow = typeof schema.notification.$inferSelect;
type NotificationPrefRow = typeof schema.notificationPref.$inferSelect;

function validation(message: string, fields?: string[]): ApiErrorException {
  return new ApiErrorException(ErrorCodes.VALIDATION_ERROR, message, { fields }, 422);
}

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function requiredString(value: unknown, field: string): string {
  const cleaned = cleanString(value);
  if (!cleaned) {
    throw validation(`${field} is required`, [field]);
  }
  return cleaned;
}

function listLimit(value: unknown): number {
  if (value === undefined || value === null) return DEFAULT_LIMIT;
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) {
    return DEFAULT_LIMIT;
  }
  return Math.min(numeric, MAX_LIMIT);
}

function cursorDate(value: unknown): Date | undefined {
  const cleaned = cleanString(value);
  if (!cleaned) return undefined;
  const parsed = new Date(cleaned);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function toNotification(row: NotificationRow): Notification {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    kind: row.kind as NotificationKind,
    title: row.title,
    body: row.body,
    resourceType: row.resourceType ?? undefined,
    resourceId: row.resourceId ?? undefined,
    channels: row.channels ?? undefined,
    readAt: row.readAt?.toISOString() ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

function toNotificationPref(row: NotificationPrefRow): NotificationPref {
  return {
    id: row.id,
    tenantId: row.tenantId,
    userId: row.userId,
    kind: row.kind,
    inApp: row.inApp,
    email: row.email,
    sms: row.sms,
    digest: row.digest as "off" | "daily" | "weekly",
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// --- Parsers ---

export function parseNotificationList(
  input: unknown,
): Required<Pick<NotificationListRequest, "limit">> &
  Pick<NotificationListRequest, "cursor" | "unreadOnly"> {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    unreadOnly: body.unreadOnly === "true" || body.unreadOnly === true,
  };
}

export function parseNotificationPrefUpdate(input: unknown): NotificationPrefUpdateRequest {
  const body = input as Record<string, unknown>;
  const kind = requiredString(body.kind, "kind");
  const digest = cleanString(body.digest);
  if (digest && !DIGEST_VALUES.has(digest)) {
    throw validation("digest must be off, daily, or weekly", ["digest"]);
  }

  return {
    kind,
    inApp: body.inApp === true || body.inApp === "true" ? true : undefined,
    email: body.email === true || body.email === "true" ? true : undefined,
    sms: body.sms === true || body.sms === "true" ? true : undefined,
    digest: digest as "off" | "daily" | "weekly" | undefined,
  };
}

// --- Notification CRUD ---

export async function listNotifications(
  actor: ActorContext,
  input: ReturnType<typeof parseNotificationList>,
): Promise<NotificationListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      eq(schema.notification.userId, actor.userId),
      cursor ? lt(schema.notification.createdAt, cursor) : undefined,
      input.unreadOnly ? isNull(schema.notification.readAt) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.notification)
      .where(and(...filters))
      .orderBy(desc(schema.notification.createdAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toNotification);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.createdAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function markNotificationRead(
  actor: ActorContext,
  id: string,
): Promise<NotificationMarkReadResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.notification)
      .set({ readAt: new Date() })
      .where(and(eq(schema.notification.id, id), eq(schema.notification.userId, actor.userId)))
      .returning({ id: schema.notification.id, readAt: schema.notification.readAt });

    if (!row) {
      throw notFound("notification");
    }

    return { id: row.id, readAt: (row.readAt ?? new Date()).toISOString() };
  });
}

// --- Notification preferences ---

export async function getNotificationPrefs(
  actor: ActorContext,
  kind?: string,
): Promise<NotificationPrefGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const filters = [
      eq(schema.notificationPref.userId, actor.userId),
      kind ? eq(schema.notificationPref.kind, kind) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.notificationPref)
      .where(and(...filters));

    return { items: rows.map(toNotificationPref) };
  });
}

export async function updateNotificationPref(
  actor: ActorContext,
  input: NotificationPrefUpdateRequest,
): Promise<NotificationPrefUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const existing = await tx
      .select()
      .from(schema.notificationPref)
      .where(
        and(
          eq(schema.notificationPref.userId, actor.userId),
          eq(schema.notificationPref.kind, input.kind),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      const [row] = await tx
        .update(schema.notificationPref)
        .set({
          inApp: input.inApp ?? existing[0].inApp,
          email: input.email ?? existing[0].email,
          sms: input.sms ?? existing[0].sms,
          digest: input.digest ?? existing[0].digest,
          updatedAt: new Date(),
        })
        .where(eq(schema.notificationPref.id, existing[0].id))
        .returning({
          id: schema.notificationPref.id,
          updatedAt: schema.notificationPref.updatedAt,
        });

      return { id: row.id, updatedAt: row.updatedAt.toISOString() };
    }

    const [row] = await tx
      .insert(schema.notificationPref)
      .values({
        tenantId: actor.tenantId,
        userId: actor.userId,
        kind: input.kind,
        inApp: input.inApp ?? true,
        email: input.email ?? true,
        sms: input.sms ?? false,
        digest: input.digest ?? "off",
      })
      .returning({ id: schema.notificationPref.id, updatedAt: schema.notificationPref.updatedAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "notification.pref.update",
      resourceType: "notification_pref",
      resourceId: row.id,
      metadata: { kind: input.kind },
    });

    return { id: row.id, updatedAt: row.updatedAt.toISOString() };
  });
}

// --- Calendar token ---

function generateToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function createCalendarToken(
  actor: ActorContext,
): Promise<CalendarTokenCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const token = generateToken();
    const [row] = await tx
      .insert(schema.calendarToken)
      .values({
        tenantId: actor.tenantId,
        userId: actor.userId,
        token,
      })
      .returning({
        id: schema.calendarToken.id,
        token: schema.calendarToken.token,
        createdAt: schema.calendarToken.createdAt,
      });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "calendar.token.create",
      resourceType: "calendar_token",
      resourceId: row.id,
    });

    return { id: row.id, token: row.token, createdAt: row.createdAt.toISOString() };
  });
}

export async function revokeCalendarToken(
  actor: ActorContext,
  id: string,
): Promise<CalendarTokenRevokeResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.calendarToken)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(schema.calendarToken.id, id),
          eq(schema.calendarToken.userId, actor.userId),
          isNull(schema.calendarToken.revokedAt),
        ),
      )
      .returning({ id: schema.calendarToken.id, revokedAt: schema.calendarToken.revokedAt });

    if (!row) {
      throw notFound("calendar_token");
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "calendar.token.revoke",
      resourceType: "calendar_token",
      resourceId: row.id,
    });

    return { id: row.id, revokedAt: (row.revokedAt ?? new Date()).toISOString() };
  });
}

// --- iCal feed ---

function escapeICal(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\n/g, "\\n");
}

function formatICalDate(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}

export async function getCalendarFeed(token: string): Promise<CalendarFeedResponse> {
  const tokenRows = await db
    .select()
    .from(schema.calendarToken)
    .where(and(eq(schema.calendarToken.token, token), isNull(schema.calendarToken.revokedAt)))
    .limit(1);

  if (tokenRows.length === 0) {
    throw notFound("calendar_token");
  }

  const tokenRow = tokenRows[0];

  return withTenantContext(tokenRow.tenantId, async (tx) => {
    const now = new Date();
    const futureLimit = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    const hearings = await tx
      .select({
        id: schema.hearing.id,
        scheduledAt: schema.hearing.scheduledAt,
        location: schema.hearing.location,
        kind: schema.hearing.kind,
        matterId: schema.hearing.matterId,
        matterTitle: schema.matter.title,
      })
      .from(schema.hearing)
      .innerJoin(schema.matter, eq(schema.hearing.matterId, schema.matter.id))
      .where(
        and(
          eq(schema.hearing.tenantId, tokenRow.tenantId),
          gte(schema.hearing.scheduledAt, now),
          lte(schema.hearing.scheduledAt, futureLimit),
          isNull(schema.hearing.deletedAt),
        ),
      )
      .orderBy(asc(schema.hearing.scheduledAt))
      .limit(100);

    const deadlines = await tx
      .select({
        id: schema.deadline.id,
        dueAt: schema.deadline.dueAt,
        label: schema.deadline.label,
        matterId: schema.deadline.matterId,
        matterTitle: schema.matter.title,
      })
      .from(schema.deadline)
      .innerJoin(schema.matter, eq(schema.deadline.matterId, schema.matter.id))
      .where(
        and(
          eq(schema.deadline.tenantId, tokenRow.tenantId),
          gte(schema.deadline.dueAt, now),
          lte(schema.deadline.dueAt, futureLimit),
          isNull(schema.deadline.deletedAt),
          isNull(schema.deadline.completedAt),
        ),
      )
      .orderBy(asc(schema.deadline.dueAt))
      .limit(100);

    const lines: string[] = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//HukukAI//Calendar//TR",
      "CALSCALE:GREGORIAN",
      "METHOD:PUBLISH",
    ];

    for (const h of hearings) {
      const start = formatICalDate(h.scheduledAt);
      const end = new Date(h.scheduledAt.getTime() + 60 * 60 * 1000);
      lines.push(
        "BEGIN:VEVENT",
        `UID:hearing-${h.id}@hukukai`,
        `DTSTAMP:${formatICalDate(now)}`,
        `DTSTART:${start}`,
        `DTEND:${formatICalDate(end)}`,
        `SUMMARY:${escapeICal(`Duruşma: ${h.matterTitle}`)}`,
        h.location ? `LOCATION:${escapeICal(h.location)}` : "",
        `DESCRIPTION:${escapeICal(`Dava: ${h.matterTitle}`)}`,
        "END:VEVENT",
      );
    }

    for (const d of deadlines) {
      const start = formatICalDate(d.dueAt);
      lines.push(
        "BEGIN:VEVENT",
        `UID:deadline-${d.id}@hukukai`,
        `DTSTAMP:${formatICalDate(now)}`,
        `DTSTART:${start}`,
        `SUMMARY:${escapeICal(`Süre: ${d.label} — ${d.matterTitle}`)}`,
        `DESCRIPTION:${escapeICal(`Süre bitişi. Dava: ${d.matterTitle}`)}`,
        "BEGIN:VALARM",
        "TRIGGER:-P1D",
        "ACTION:DISPLAY",
        `DESCRIPTION:${escapeICal("Süre yarın doluyor")}`,
        "END:VALARM",
        "END:VEVENT",
      );
    }

    lines.push("END:VCALENDAR");

    return { ics: lines.filter(Boolean).join("\r\n") };
  });
}
