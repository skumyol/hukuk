// SPEC-004 §10 — AI run history endpoints (ai.run.list, ai.run.get)

import type { AiRunListResponse, AiRunGetResponse, AiRunListItem } from "@hukukai/contracts";
import type { AiClaim, CitationSpan } from "@hukukai/domain";
import { and, desc, eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import { writeAuditEvent } from "../audit/writer";

type ActorContext = {
  tenantId: string;
  userId: string;
};

function serializeRunItem(row: typeof schema.aiRun.$inferSelect): AiRunListItem {
  return {
    id: row.id,
    matterId: row.matterId ?? undefined,
    mode: row.mode as AiRunListItem["mode"],
    dataClass: row.dataClass as AiRunListItem["dataClass"],
    status: row.status ?? "unknown",
    confidence: row.confidence ?? undefined,
    provider: row.provider ?? undefined,
    model: row.model ?? undefined,
    masked: row.masked,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listAiRuns(
  actor: ActorContext,
  params: {
    matterId?: string;
    mode?: string;
    limit?: number;
    cursor?: string;
  },
): Promise<AiRunListResponse> {
  const limit = Math.min(params.limit ?? 25, 100);

  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [];
    if (params.matterId) {
      conditions.push(eq(schema.aiRun.matterId, params.matterId));
    }
    if (params.mode) {
      conditions.push(eq(schema.aiRun.mode, params.mode));
    }

    const rows = await tx
      .select()
      .from(schema.aiRun)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.aiRun.createdAt))
      .limit(limit + 1);

    const hasMore = rows.length > limit;
    const items = hasMore ? rows.slice(0, limit) : rows;

    const result = {
      items: items.map(serializeRunItem),
      nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
    };

    // Audit event for ai.run.list
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "ai.run.list",
      resourceType: "ai_run",
      metadata: {
        matterId: params.matterId,
        mode: params.mode,
        resultCount: result.items.length,
      },
    });

    return result;
  });
}

export async function getAiRun(actor: ActorContext, id: string): Promise<AiRunGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [runRow] = await tx
      .select()
      .from(schema.aiRun)
      .where(eq(schema.aiRun.id, id))
      .limit(1);

    if (!runRow) {
      throw new ApiErrorException(ErrorCodes.NOT_FOUND, "AI run not found", undefined, 404);
    }

    const item = serializeRunItem(runRow);

    const run = {
      ...item,
      userId: runRow.userId,
      answer: runRow.answer ?? undefined,
      promptTokens: runRow.promptTokens ?? undefined,
      completionTokens: runRow.completionTokens ?? undefined,
      processingBasisId: runRow.processingBasisId ?? undefined,
      consentId: runRow.consentId ?? undefined,
      updatedAt: runRow.updatedAt.toISOString(),
    };

    const claimRows = await tx
      .select()
      .from(schema.aiClaim)
      .where(eq(schema.aiClaim.aiRunId, id));

    const claims: AiClaim[] = claimRows.map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      aiRunId: c.aiRunId,
      claimText: c.claimText,
      verification: c.verification as AiClaim["verification"],
      reason: c.reason ?? undefined,
      createdAt: c.createdAt.toISOString(),
    }));

    const citationRows = await tx
      .select()
      .from(schema.citationSpan)
      .where(eq(schema.citationSpan.aiRunId, id));

    const citations: CitationSpan[] = citationRows.map((c) => ({
      id: c.id,
      tenantId: c.tenantId,
      aiRunId: c.aiRunId,
      documentId: c.documentId,
      chunkId: c.chunkId ?? undefined,
      page: c.page ?? undefined,
      snippet: c.snippet ?? undefined,
      verification: c.verification as CitationSpan["verification"],
      createdAt: c.createdAt.toISOString(),
    }));

    // Audit event for ai.run.get
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "ai.run.get",
      resourceType: "ai_run",
      resourceId: id,
      metadata: {
        mode: runRow.mode,
        status: runRow.status,
      },
    });

    return { run, claims, citations };
  });
}
