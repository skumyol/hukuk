import type { UyapJobCreateResponse, UyapJobListResponse } from "@hukukai/contracts";
import { and, desc, eq, inArray } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

const UYAP_JOB_KINDS = [
  "uyap_portal_assist",
  "uyap_document_send",
  "uyap_query",
  "uets_ingest",
] as const;

// Commands that require user confirmation before execution
const CONFIRMATION_REQUIRED_COMMANDS = new Set([
  "uyap.prepareSend",
  "uyap.confirmSend",
  "sign.eimza",
  "sign.mobil",
]);

export async function createUyapJob(
  actor: ActorContext,
  params: {
    kind: "uyap_portal_assist" | "uyap_document_send" | "uyap_query" | "uets_ingest";
    matterId?: string;
    command: string;
    params: Record<string, unknown>;
  },
): Promise<UyapJobCreateResponse> {
  const requiresConfirmation = CONFIRMATION_REQUIRED_COMMANDS.has(params.command);

  const jobId = await withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(schema.job)
      .values({
        tenantId: actor.tenantId,
        kind: params.kind,
        status: requiresConfirmation ? "awaiting_user" : "queued",
        matterId: params.matterId,
        payload: { command: params.command, params: params.params },
        requiresUserConfirmation: requiresConfirmation,
        createdByUserId: actor.userId,
      })
      .returning({ id: schema.job.id });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "uyap.job_created",
      resourceType: "job",
      resourceId: row.id,
      metadata: { kind: params.kind, command: params.command },
    });

    return row.id;
  });

  if (!requiresConfirmation) {
    await enqueue({
      kind: params.kind,
      tenantId: actor.tenantId,
      matterId: params.matterId,
      payload: { command: params.command, params: params.params },
      createdByUserId: actor.userId,
    });
  }

  return {
    jobId,
    status: requiresConfirmation ? "awaiting_user" : "queued",
  };
}

export async function listUyapJobs(
  actor: ActorContext,
  params: {
    status?: string;
    kind?: string;
    matterId?: string;
    limit?: number;
    cursor?: string;
  },
): Promise<UyapJobListResponse> {
  const limit = Math.min(params.limit ?? 25, 100);

  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [
      inArray(schema.job.kind, [...UYAP_JOB_KINDS] as never),
    ];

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
      .where(and(...conditions))
      .orderBy(desc(schema.job.createdAt))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    return {
      items: items.map((row) => ({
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
      })),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
    };
  });
}
