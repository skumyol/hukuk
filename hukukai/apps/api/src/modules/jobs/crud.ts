import type {
  JobCancelResponse,
  JobConfirmResponse,
  JobGetResponse,
  JobListResponse,
} from "@hukukai/contracts";
import { and, desc, eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { cancelJob, confirmJob } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
  mfaVerified?: boolean;
};

function serializeJob(row: typeof schema.job.$inferSelect): JobGetResponse {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId ?? undefined,
    kind: row.kind,
    status: row.status,
    requiresUserConfirmation: row.requiresUserConfirmation,
    confirmedByUserId: row.confirmedByUserId ?? undefined,
    confirmedAt: row.confirmedAt?.toISOString(),
    attempts: row.attempts,
    maxAttempts: row.maxAttempts ?? undefined,
    idempotencyKey: row.idempotencyKey ?? undefined,
    deadLetter: row.deadLetter,
    error: row.error ?? undefined,
    resultRef: row.resultRef ?? undefined,
    cancelledAt: row.cancelledAt?.toISOString(),
    startedAt: row.startedAt?.toISOString(),
    finishedAt: row.finishedAt?.toISOString(),
    lastHeartbeatAt: row.lastHeartbeatAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function listJobs(
  actor: ActorContext,
  params: {
    status?: string;
    kind?: string;
    matterId?: string;
    limit?: number;
    cursor?: string;
  },
): Promise<JobListResponse> {
  const limit = Math.min(params.limit ?? 25, 100);

  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [];
    if (params.status) {
      conditions.push(eq(schema.job.status, params.status as never));
    }
    if (params.kind) {
      conditions.push(eq(schema.job.kind, params.kind as never));
    }
    if (params.matterId) {
      conditions.push(eq(schema.job.matterId, params.matterId));
    }

    const rows = await tx
      .select()
      .from(schema.job)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.job.createdAt))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map(serializeJob),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
    };
  });
}

export async function getJob(actor: ActorContext, id: string): Promise<JobGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx.select().from(schema.job).where(eq(schema.job.id, id)).limit(1);

    if (!row) {
      throw new ApiErrorException(ErrorCodes.NOT_FOUND, "Job not found", undefined, 404);
    }

    return serializeJob(row);
  });
}

export async function cancelJobAction(actor: ActorContext, id: string): Promise<JobCancelResponse> {
  await cancelJob(actor.tenantId, id);

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "job.cancel",
      resourceType: "job",
      resourceId: id,
    });
  });

  return {
    id,
    cancelledAt: new Date().toISOString(),
  };
}

const UYAP_JOB_KINDS_FOR_MFA = new Set([
  "uyap_portal_assist",
  "uyap_document_send",
  "uyap_query",
  "uets_ingest",
]);

export async function confirmJobAction(
  actor: ActorContext,
  id: string,
): Promise<JobConfirmResponse> {
  // Threat-model P1: require MFA for UYAP job confirmation
  if (actor.mfaVerified === false) {
    const [job] = await withTenantContext(actor.tenantId, async (tx) => {
      return tx
        .select({ kind: schema.job.kind })
        .from(schema.job)
        .where(eq(schema.job.id, id))
        .limit(1);
    });
    if (job && UYAP_JOB_KINDS_FOR_MFA.has(job.kind)) {
      throw new ApiErrorException(
        ErrorCodes.FORBIDDEN,
        "MFA required to confirm UYAP jobs",
        undefined,
        403,
      );
    }
  }

  await confirmJob(actor.tenantId, id, actor.userId);

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "job.confirm",
      resourceType: "job",
      resourceId: id,
    });
  });

  return {
    id,
    confirmedAt: new Date().toISOString(),
  };
}
