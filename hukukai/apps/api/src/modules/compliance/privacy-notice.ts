// KVKK m.10 — Privacy notice CRUD (aydınlatma & açık rıza)
// launch-blocker L2

import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import type {
  NoticeKind,
  PrivacyNoticeCreateRequest,
  PrivacyNoticeCreateResponse,
  PrivacyNoticeItem,
  PrivacyNoticeListRequest,
  PrivacyNoticeListResponse,
  PrivacyNoticeUpdateRequest,
  PrivacyNoticeUpdateResponse,
} from "@hukukai/contracts";

type ActorContext = {
  tenantId: string;
  userId: string;
};

function toItem(r: typeof schema.privacyNotice.$inferSelect): PrivacyNoticeItem {
  return {
    id: r.id,
    tenantId: r.tenantId,
    kind: r.kind as NoticeKind,
    scope: r.scope,
    title: r.title,
    body: r.body,
    version: r.version,
    isActive: r.isActive,
    publishedAt: r.publishedAt?.toISOString() ?? null,
    createdByUserId: r.createdByUserId,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

// Get the active notice for a given kind+scope.
// Falls back to system default (tenant_id IS NULL) if no tenant-specific notice exists.
export async function getActiveNotice(
  actor: ActorContext,
  kind: NoticeKind,
  scope?: string,
): Promise<PrivacyNoticeItem> {
  return withTenantContext(actor.tenantId, async (tx) => {
    // Try tenant-specific active notice first
    const conditions = [
      eq(schema.privacyNotice.kind, kind),
      eq(schema.privacyNotice.isActive, true),
      scope
        ? eq(schema.privacyNotice.scope, scope as never)
        : isNull(schema.privacyNotice.scope),
    ];

    const tenantRows = await tx
      .select()
      .from(schema.privacyNotice)
      .where(and(eq(schema.privacyNotice.tenantId, actor.tenantId), ...conditions))
      .orderBy(desc(schema.privacyNotice.version))
      .limit(1);

    if (tenantRows.length > 0) {
      return toItem(tenantRows[0]);
    }

    // Fall back to system default (tenant_id IS NULL)
    const systemRows = await tx
      .select()
      .from(schema.privacyNotice)
      .where(and(isNull(schema.privacyNotice.tenantId), ...conditions))
      .orderBy(desc(schema.privacyNotice.version))
      .limit(1);

    if (systemRows.length > 0) {
      return toItem(systemRows[0]);
    }

    throw new ApiErrorException(
      ErrorCodes.NOT_FOUND,
      `No active privacy notice found for kind=${kind}${scope ? ` scope=${scope}` : ""}`,
      undefined,
      404,
    );
  });
}

export async function listNotices(
  actor: ActorContext,
  input: PrivacyNoticeListRequest,
): Promise<PrivacyNoticeListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [
      or(
        eq(schema.privacyNotice.tenantId, actor.tenantId),
        isNull(schema.privacyNotice.tenantId),
      ),
    ];

    if (input.kind) {
      conditions.push(eq(schema.privacyNotice.kind, input.kind as never));
    }
    if (input.scope) {
      conditions.push(eq(schema.privacyNotice.scope, input.scope as never));
    }
    if (!input.includeInactive) {
      conditions.push(eq(schema.privacyNotice.isActive, true));
    }

    const rows = await tx
      .select()
      .from(schema.privacyNotice)
      .where(and(...conditions))
      .orderBy(desc(schema.privacyNotice.updatedAt));

    return { items: rows.map(toItem) };
  });
}

export async function createNotice(
  actor: ActorContext,
  input: PrivacyNoticeCreateRequest,
): Promise<PrivacyNoticeCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    // Deactivate previous active notice for same kind+scope
    await tx
      .update(schema.privacyNotice)
      .set({ isActive: false, updatedAt: new Date() })
      .where(
        and(
          eq(schema.privacyNotice.tenantId, actor.tenantId),
          eq(schema.privacyNotice.kind, input.kind as never),
          input.scope
            ? eq(schema.privacyNotice.scope, input.scope as never)
            : isNull(schema.privacyNotice.scope),
          eq(schema.privacyNotice.isActive, true),
        ),
      );

    // Get next version number
    const versionRows = await tx
      .select({ maxVersion: sql<number>`coalesce(max(${schema.privacyNotice.version}), 0)` })
      .from(schema.privacyNotice)
      .where(
        and(
          eq(schema.privacyNotice.tenantId, actor.tenantId),
          eq(schema.privacyNotice.kind, input.kind as never),
          input.scope
            ? eq(schema.privacyNotice.scope, input.scope as never)
            : isNull(schema.privacyNotice.scope),
        ),
      );

    const nextVersion = (versionRows[0]?.maxVersion ?? 0) + 1;

    const [row] = await tx
      .insert(schema.privacyNotice)
      .values({
        tenantId: actor.tenantId,
        kind: input.kind as never,
        scope: (input.scope as never) ?? null,
        title: input.title,
        body: input.body,
        version: nextVersion,
        isActive: true,
        publishedAt: new Date(),
        createdByUserId: actor.userId,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "privacy_notice.create",
      resourceType: "privacy_notice",
      resourceId: row.id,
      metadata: { kind: input.kind, scope: input.scope, version: nextVersion },
    });

    return toItem(row);
  });
}

export async function updateNotice(
  actor: ActorContext,
  input: PrivacyNoticeUpdateRequest,
): Promise<PrivacyNoticeUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.title !== undefined) updates.title = input.title;
    if (input.body !== undefined) updates.body = input.body;
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const [row] = await tx
      .update(schema.privacyNotice)
      .set(updates)
      .where(
        and(
          eq(schema.privacyNotice.id, input.id),
          eq(schema.privacyNotice.tenantId, actor.tenantId),
        ),
      )
      .returning();

    if (!row) {
      throw new ApiErrorException(
        ErrorCodes.NOT_FOUND,
        "Privacy notice not found or not owned by tenant",
        undefined,
        404,
      );
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "privacy_notice.update",
      resourceType: "privacy_notice",
      resourceId: row.id,
      metadata: updates,
    });

    return toItem(row);
  });
}
