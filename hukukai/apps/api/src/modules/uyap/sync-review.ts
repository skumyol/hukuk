import { createHash } from "node:crypto";
import type {
  UyapPageSnapshot,
  UyapSyncDiff,
  UyapSyncReview,
  UyapSyncReviewListResponse,
  UyapSyncReviewRequest,
  UyapSyncReviewResolveResponse,
} from "@hukukai/contracts";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

type SyncReviewPayload = {
  type: "uyap_sync_review";
  review: UyapSyncReview;
};

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

function validation(message: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.VALIDATION_ERROR, message, undefined, 422);
}

export async function submitUyapSyncReview(
  actor: ActorContext,
  input: UyapSyncReviewRequest,
): Promise<{ review: UyapSyncReview }> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const local = input.matterId ? await localMatterData(tx, input.matterId) : null;
    if (input.matterId && !local) throw notFound("Matter");

    const review = createReview(input.snapshot, local);
    const existing = await findReviewJob(tx, review.id);
    if (existing) {
      await tx
        .update(schema.job)
        .set({
          status: review.status === "pending_review" ? "awaiting_user" : "succeeded",
          payload: { type: "uyap_sync_review", review } satisfies SyncReviewPayload,
          updatedAt: new Date(),
        })
        .where(eq(schema.job.id, existing.id));
    } else {
      await tx.insert(schema.job).values({
        tenantId: actor.tenantId,
        kind: "uyap_portal_assist",
        status: review.status === "pending_review" ? "awaiting_user" : "succeeded",
        matterId: review.matterId ?? undefined,
        payload: { type: "uyap_sync_review", review } satisfies SyncReviewPayload,
        idempotencyKey: review.id,
        createdByUserId: actor.userId,
      });
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "uyap.sync_review_submitted",
      resourceType: "uyap_sync_review",
      resourceId: review.id,
      metadata: {
        matterId: review.matterId,
        status: review.status,
        diffCount: review.diffs.length,
        snapshotUrl: review.snapshot.url,
      },
    });

    return { review };
  });
}

export async function listUyapSyncReviews(
  actor: ActorContext,
  params: { matterId?: string; status?: UyapSyncReview["status"]; limit?: number },
): Promise<UyapSyncReviewListResponse> {
  const limit = Math.min(params.limit ?? 25, 100);
  return withTenantContext(actor.tenantId, async (tx) => {
    const rows = await tx
      .select()
      .from(schema.job)
      .where(
        and(
          eq(schema.job.kind, "uyap_portal_assist"),
          params.matterId ? eq(schema.job.matterId, params.matterId) : undefined,
          params.status
            ? eq(schema.job.status, statusToJobStatus(params.status))
            : inArray(schema.job.status, ["awaiting_user", "succeeded", "cancelled"]),
        ),
      )
      .orderBy(desc(schema.job.createdAt))
      .limit(limit);

    const items = rows
      .map((row) => parsePayload(row.payload))
      .filter((payload): payload is SyncReviewPayload => payload?.type === "uyap_sync_review")
      .map((payload) => payload.review)
      .filter((review) => (params.status ? review.status === params.status : true));

    return { items };
  });
}

export async function approveUyapSyncReview(
  actor: ActorContext,
  input: { reviewId?: string; matterId?: string; snapshot?: UyapPageSnapshot },
): Promise<UyapSyncReviewResolveResponse> {
  return resolveUyapSyncReview(actor, input, "approved");
}

export async function rejectUyapSyncReview(
  actor: ActorContext,
  input: { reviewId?: string; matterId?: string; snapshot?: UyapPageSnapshot },
): Promise<UyapSyncReviewResolveResponse> {
  return resolveUyapSyncReview(actor, input, "rejected");
}

async function resolveUyapSyncReview(
  actor: ActorContext,
  input: { reviewId?: string; matterId?: string; snapshot?: UyapPageSnapshot },
  status: "approved" | "rejected",
): Promise<UyapSyncReviewResolveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const reviewId =
      input.reviewId ??
      (input.snapshot ? syncReviewId(input.snapshot, input.matterId ?? null) : undefined);
    if (!reviewId) throw validation("reviewId or snapshot is required");

    const jobRow = await findReviewJob(tx, reviewId);
    if (!jobRow) throw notFound("UYAP sync review");
    const payload = parsePayload(jobRow.payload);
    if (!payload) throw notFound("UYAP sync review");

    const review = payload.review;
    if (review.status !== "pending_review") {
      return { status: review.status === "rejected" ? "rejected" : "approved" };
    }

    const applied = status === "approved" ? await applyReviewDiffs(tx, actor, review) : undefined;
    const resolvedReview = { ...review, status };
    await tx
      .update(schema.job)
      .set({
        status: status === "approved" ? "succeeded" : "cancelled",
        payload: { type: "uyap_sync_review", review: resolvedReview } satisfies SyncReviewPayload,
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(schema.job.id, jobRow.id));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: status === "approved" ? "uyap.sync_review_approved" : "uyap.sync_review_rejected",
      resourceType: "uyap_sync_review",
      resourceId: review.id,
      metadata: {
        matterId: review.matterId,
        diffCount: review.diffs.length,
        applied,
      },
    });

    return { status, applied };
  });
}

function createReview(snapshot: UyapPageSnapshot, local: LocalMatterData | null): UyapSyncReview {
  const diffs = buildDiff(snapshot, local);
  const matterId = local?.matterId ?? null;
  return {
    id: syncReviewId(snapshot, matterId),
    snapshot,
    matterId,
    diffs,
    status: diffs.length === 0 ? "auto_applied" : "pending_review",
  };
}

type LocalMatterData = {
  matterId: string;
  esasNo?: string;
  kararNo?: string;
  davaci?: string;
  davali?: string;
  mahkeme?: string;
  openedOn?: string;
  courtStatus?: string;
  hearingDates: string[];
};

async function localMatterData(tx: Tx, matterId: string): Promise<LocalMatterData | null> {
  const [matter] = await tx
    .select({ id: schema.matter.id })
    .from(schema.matter)
    .where(and(eq(schema.matter.id, matterId), isNull(schema.matter.deletedAt)))
    .limit(1);
  if (!matter) return null;

  const courtFiles = await tx
    .select()
    .from(schema.courtFile)
    .where(and(eq(schema.courtFile.matterId, matterId), isNull(schema.courtFile.deletedAt)))
    .limit(1);
  const parties = await tx
    .select()
    .from(schema.party)
    .where(and(eq(schema.party.matterId, matterId), isNull(schema.party.deletedAt)));
  const hearings = await tx
    .select()
    .from(schema.hearing)
    .where(and(eq(schema.hearing.matterId, matterId), isNull(schema.hearing.deletedAt)));

  return {
    matterId,
    esasNo: courtFiles[0]?.esasNo ?? undefined,
    kararNo: courtFiles[0]?.kararNo ?? undefined,
    mahkeme: courtFiles[0]?.courtName ?? undefined,
    openedOn: courtFiles[0]?.openedOn ?? undefined,
    courtStatus: courtFiles[0]?.status ?? undefined,
    davaci: parties.find((party) => party.role === "davaci")?.displayName,
    davali: parties.find((party) => party.role === "davali")?.displayName,
    hearingDates: hearings.map((hearing) => hearing.scheduledAt.toISOString().slice(0, 10)),
  };
}

export function buildUyapSyncDiff(
  snapshot: UyapPageSnapshot,
  local: LocalMatterData | null,
): UyapSyncDiff[] {
  const diffs: UyapSyncDiff[] = [];
  const findBlock = (label: string) =>
    snapshot.visibleTextBlocks.find((block) =>
      block.label.toLowerCase().includes(label.toLowerCase()),
    );
  const compare = (field: string, uyapValue: string, localValue: string | undefined) => {
    if (!uyapValue) return;
    if (!localValue) diffs.push({ field, uyapValue, localValue: null, action: "add" });
    else if (uyapValue !== localValue)
      diffs.push({ field, uyapValue, localValue, action: "update" });
  };

  compare(
    "esasNo",
    findBlock("Esas No")?.value ?? findBlock("Dosya No")?.value ?? "",
    local?.esasNo,
  );
  compare("kararNo", findBlock("Karar No")?.value ?? "", local?.kararNo);
  compare("davaci", findBlock("Davacı")?.value ?? "", local?.davaci);
  compare("davali", findBlock("Davalı")?.value ?? "", local?.davali);
  compare("mahkeme", findBlock("Mahkeme")?.value ?? "", local?.mahkeme);
  compare(
    "openedOn",
    normalizeUyapDate(findBlock("Açılış Tarihi")?.value ?? findBlock("Acilis Tarihi")?.value ?? ""),
    local?.openedOn,
  );
  compare("courtStatus", findBlock("Durum")?.value ?? "", local?.courtStatus);

  const hearingsTable = snapshot.tables.find((table) => table.title === "Duruşmalar");
  for (const row of hearingsTable?.rows ?? []) {
    const date = row[0];
    const time = row[1];
    if (date && !local?.hearingDates.includes(date)) {
      const uyapValue = time ? `${date} ${time}` : date;
      diffs.push({ field: `hearing:${date}`, uyapValue, localValue: null, action: "add" });
    }
  }
  return diffs;
}

function buildDiff(snapshot: UyapPageSnapshot, local: LocalMatterData | null): UyapSyncDiff[] {
  return buildUyapSyncDiff(snapshot, local);
}

async function applyReviewDiffs(tx: Tx, actor: ActorContext, review: UyapSyncReview) {
  if (!review.matterId) throw validation("matterId is required to approve sync review");
  const applied: { courtFileId?: string; partyIds: string[]; hearingIds: string[] } = {
    partyIds: [],
    hearingIds: [],
  };
  const courtFields = {
    esasNo: review.diffs.find((diff) => diff.field === "esasNo")?.uyapValue,
    kararNo: review.diffs.find((diff) => diff.field === "kararNo")?.uyapValue,
    mahkeme: review.diffs.find((diff) => diff.field === "mahkeme")?.uyapValue,
    openedOn: review.diffs.find((diff) => diff.field === "openedOn")?.uyapValue,
    courtStatus: review.diffs.find((diff) => diff.field === "courtStatus")?.uyapValue,
  };
  if (
    courtFields.esasNo ||
    courtFields.kararNo ||
    courtFields.mahkeme ||
    courtFields.openedOn ||
    courtFields.courtStatus
  ) {
    const [existing] = await tx
      .select()
      .from(schema.courtFile)
      .where(
        and(eq(schema.courtFile.matterId, review.matterId), isNull(schema.courtFile.deletedAt)),
      )
      .limit(1);
    if (existing) {
      await tx
        .update(schema.courtFile)
        .set({
          esasNo: courtFields.esasNo ?? existing.esasNo,
          kararNo: courtFields.kararNo ?? existing.kararNo,
          courtName: courtFields.mahkeme ?? existing.courtName,
          openedOn: courtFields.openedOn ?? existing.openedOn,
          status: courtFields.courtStatus ?? existing.status,
          uyapFileRef: review.snapshot.url,
          updatedAt: new Date(),
        })
        .where(eq(schema.courtFile.id, existing.id));
      applied.courtFileId = existing.id;
    } else {
      const [row] = await tx
        .insert(schema.courtFile)
        .values({
          tenantId: actor.tenantId,
          matterId: review.matterId,
          esasNo: courtFields.esasNo,
          kararNo: courtFields.kararNo,
          courtName: courtFields.mahkeme,
          branch: "hukuk",
          uyapFileRef: review.snapshot.url,
          openedOn: courtFields.openedOn,
          status: courtFields.courtStatus ?? "needs_review",
        })
        .returning({ id: schema.courtFile.id });
      applied.courtFileId = row.id;
    }
  }

  for (const [field, role] of [
    ["davaci", "davaci"],
    ["davali", "davali"],
  ] as const) {
    const value = review.diffs.find((diff) => diff.field === field)?.uyapValue;
    if (!value) continue;
    const [existing] = await tx
      .select()
      .from(schema.party)
      .where(
        and(
          eq(schema.party.matterId, review.matterId),
          eq(schema.party.role, role),
          isNull(schema.party.deletedAt),
        ),
      )
      .limit(1);
    if (existing) {
      await tx
        .update(schema.party)
        .set({ displayName: value, updatedAt: new Date() })
        .where(eq(schema.party.id, existing.id));
      applied.partyIds.push(existing.id);
    } else {
      const [row] = await tx
        .insert(schema.party)
        .values({
          tenantId: actor.tenantId,
          matterId: review.matterId,
          role,
          displayName: value,
          isClient: false,
        })
        .returning({ id: schema.party.id });
      applied.partyIds.push(row.id);
    }
  }

  for (const diff of review.diffs.filter((item) => item.field.startsWith("hearing:"))) {
    const scheduledAt = parseUyapHearingDateTime(diff.uyapValue);
    if (Number.isNaN(scheduledAt.getTime())) continue;
    const [existing] = await tx
      .select({ id: schema.hearing.id })
      .from(schema.hearing)
      .where(
        and(
          eq(schema.hearing.matterId, review.matterId),
          eq(schema.hearing.scheduledAt, scheduledAt),
          isNull(schema.hearing.deletedAt),
        ),
      )
      .limit(1);
    if (existing) continue;
    const [row] = await tx
      .insert(schema.hearing)
      .values({
        tenantId: actor.tenantId,
        matterId: review.matterId,
        scheduledAt,
        kind: "UYAP duruşma",
        source: "uyap",
      })
      .returning({ id: schema.hearing.id });
    applied.hearingIds.push(row.id);
  }

  return applied;
}

export function parseUyapHearingDateTime(value: string): Date {
  const trimmed = value.trim();
  const isoLike = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2})?)?/);
  if (isoLike) return new Date(`${isoLike[1]}T${isoLike[2] ?? "09:00"}:00.000Z`);

  const turkishDate = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}:\d{2}))?/);
  if (turkishDate) {
    const [, day, month, year, time] = turkishDate;
    return new Date(`${year}-${month}-${day}T${time ?? "09:00"}:00.000Z`);
  }

  return new Date(Number.NaN);
}

function normalizeUyapDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const isoLike = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoLike) return isoLike[1];
  const turkishDate = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (turkishDate) {
    const [, day, month, year] = turkishDate;
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}

async function findReviewJob(tx: Tx, reviewId: string) {
  const [row] = await tx
    .select()
    .from(schema.job)
    .where(and(eq(schema.job.kind, "uyap_portal_assist"), eq(schema.job.idempotencyKey, reviewId)))
    .limit(1);
  return row ?? null;
}

function parsePayload(payload: unknown): SyncReviewPayload | null {
  if (!payload || typeof payload !== "object") return null;
  const maybe = payload as Partial<SyncReviewPayload>;
  if (maybe.type !== "uyap_sync_review" || !maybe.review) return null;
  return maybe as SyncReviewPayload;
}

function statusToJobStatus(status: UyapSyncReview["status"]) {
  if (status === "pending_review") return "awaiting_user";
  if (status === "rejected") return "cancelled";
  return "succeeded";
}

function syncReviewId(snapshot: UyapPageSnapshot, matterId: string | null): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        matterId,
        pageType: snapshot.pageType,
        url: snapshot.url,
        capturedAt: snapshot.capturedAt,
      }),
    )
    .digest("hex");
}
