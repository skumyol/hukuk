import type {
  KararlarGetDecisionRequest,
  KararlarGetDecisionResponse,
  KararlarListPinnedResponse,
  KararlarPinPrecedentRequest,
  KararlarPinPrecedentResponse,
  KararlarSearchMevzuatRequest,
  KararlarSearchMevzuatResponse,
  KararlarSearchRequest,
  KararlarSearchResponse,
  KararlarUnpinPrecedentResponse,
} from "@hukukai/contracts";
import type { CourtSource, DecisionText, PinnedPrecedent } from "@hukukai/domain";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import { searchMevzuat } from "./mevzuat-provider";
import { type ToolCall, validateToolCalls } from "./tool-validator";
import { getYargiMcpClient, type SearchParams } from "./yargi-mcp-client";

type ActorContext = {
  tenantId: string;
  userId: string;
};

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function cursorDate(value: unknown): Date | undefined {
  const cleaned = cleanString(value);
  if (!cleaned) return undefined;
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed;
}

function listLimit(value: unknown): number {
  if (value === undefined || value === null) return DEFAULT_LIMIT;
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) return DEFAULT_LIMIT;
  return Math.min(numeric, MAX_LIMIT);
}

// --- ToolValidator integration (SPEC-012 §4) ---

const COURT_TO_SEARCH_TOOL: Record<string, string> = {
  yargitay: "search_yargitay",
  danistay: "search_danistay",
  aym: "search_aym",
  emsal: "search_emsal",
};

async function paramsHash(params: Record<string, unknown>): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(JSON.stringify(params));
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

function validateTool(toolName: string, params: Record<string, unknown>): void {
  const call: ToolCall = { tool: toolName, params };
  const result = validateToolCalls([call]);
  if (!result.ok) {
    if (result.reason === "pending_confirmation") {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        `Tool ${toolName} requires confirmation: ${(result as { estimate: string }).estimate}`,
        undefined,
        429,
      );
    }
    throw new ApiErrorException(ErrorCodes.VALIDATION_ERROR, result.reason, undefined, 422);
  }
}

type ToolAuditContext = {
  toolName: string;
  dataClass: string;
  toolParams: Record<string, unknown>;
};

export async function executeSearchDecisions(
  actor: ActorContext,
  input: KararlarSearchRequest,
): Promise<KararlarSearchResponse> {
  const toolName = COURT_TO_SEARCH_TOOL[input.court] ?? `search_${input.court}`;
  const toolParams: Record<string, unknown> = {
    keywords: input.keywords,
    daire: input.daire,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    exactPhrase: input.exactPhrase,
  };
  validateTool(toolName, toolParams);
  return searchDecisions(actor, input, { toolName, dataClass: "public", toolParams });
}

export async function executeGetDecision(
  actor: ActorContext,
  input: KararlarGetDecisionRequest,
): Promise<KararlarGetDecisionResponse> {
  const toolName = "get_decision";
  const toolParams: Record<string, unknown> = {
    decisionId: input.decisionId,
    court: input.court,
  };
  validateTool(toolName, toolParams);
  return getDecision(actor, input, { toolName, dataClass: "public", toolParams });
}

export async function executeSearchMevzuat(
  actor: ActorContext,
  input: KararlarSearchMevzuatRequest,
): Promise<KararlarSearchMevzuatResponse> {
  const toolName = "search_mevzuat";
  const toolParams: Record<string, unknown> = {
    kanun: input.kanun,
    madde: input.madde,
    query: input.query,
  };
  validateTool(toolName, toolParams);
  return searchMevzuatHandler(actor, input, { toolName, dataClass: "public", toolParams });
}

export async function executePinPrecedent(
  actor: ActorContext,
  input: KararlarPinPrecedentRequest,
): Promise<KararlarPinPrecedentResponse> {
  const toolName = "pin_precedent";
  const toolParams: Record<string, unknown> = {
    decisionId: input.decisionId,
    court: input.court,
    snippet: input.snippet,
    matterId: input.matterId,
  };
  validateTool(toolName, toolParams);
  return pinPrecedent(actor, input, { toolName, dataClass: "mixed", toolParams });
}

// --- Search decisions (Yargı MCP) ---

export async function searchDecisions(
  actor: ActorContext,
  input: KararlarSearchRequest,
  auditCtx?: ToolAuditContext,
): Promise<KararlarSearchResponse> {
  const client = getYargiMcpClient();
  const params: SearchParams = {
    court: input.court as CourtSource,
    keywords: input.keywords,
    daire: input.daire,
    dateFrom: input.dateFrom,
    dateTo: input.dateTo,
    exactPhrase: input.exactPhrase,
    page: input.page ?? 1,
  };

  let result: { items: import("@hukukai/domain").LegalDecision[]; total?: number };
  try {
    result = await client.search(params);
  } catch (err) {
    console.error("[kararlar] MCP search failed:", err);
    result = { items: [], total: 0 };
  }

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "kararlar.search",
      resourceType: "decision",
      metadata: {
        court: input.court,
        keywords: input.keywords,
        resultCount: result.items.length,
        ...(auditCtx
          ? {
              tool: auditCtx.toolName,
              dataClass: auditCtx.dataClass,
              paramsHash: await paramsHash(auditCtx.toolParams),
            }
          : {}),
      },
    });
  });

  return {
    items: result.items,
    total: result.total,
    page: input.page ?? 1,
  };
}

// --- Get full decision text ---

export async function getDecision(
  actor: ActorContext,
  input: KararlarGetDecisionRequest,
  auditCtx?: ToolAuditContext,
): Promise<KararlarGetDecisionResponse> {
  const client = getYargiMcpClient();
  let result: DecisionText;
  try {
    result = await client.getDecision({
      decisionId: input.decisionId,
      court: input.court as CourtSource,
    });
  } catch (err) {
    console.error("[kararlar] MCP getDecision failed:", err);
    result = {
      id: input.decisionId,
      court: input.court as CourtSource,
      markdown: "",
    };
  }

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "kararlar.getDecision",
      resourceType: "decision",
      resourceId: input.decisionId,
      metadata: {
        court: input.court,
        ...(auditCtx
          ? {
              tool: auditCtx.toolName,
              dataClass: auditCtx.dataClass,
              paramsHash: await paramsHash(auditCtx.toolParams),
            }
          : {}),
      },
    });
  });

  return result;
}

// --- Search mevzuat ---

export async function searchMevzuatHandler(
  actor: ActorContext,
  input: KararlarSearchMevzuatRequest,
  auditCtx?: ToolAuditContext,
): Promise<KararlarSearchMevzuatResponse> {
  let result: KararlarSearchMevzuatResponse;
  try {
    result = await searchMevzuat({
      kanun: input.kanun,
      madde: input.madde,
      query: input.query,
    });
  } finally {
    await withTenantContext(actor.tenantId, async (tx) => {
      await writeAuditEvent(tx, {
        actorUserId: actor.userId,
        action: "kararlar.searchMevzuat",
        resourceType: "legislation",
        metadata: {
          kanun: input.kanun,
          madde: input.madde,
          query: input.query,
          ...(auditCtx
            ? {
                tool: auditCtx.toolName,
                dataClass: auditCtx.dataClass,
                paramsHash: await paramsHash(auditCtx.toolParams),
              }
            : {}),
        },
      });
    });
  }

  return result;
}

// --- Pin precedent into tenant index ---

export async function pinPrecedent(
  actor: ActorContext,
  input: KararlarPinPrecedentRequest,
  auditCtx?: ToolAuditContext,
): Promise<KararlarPinPrecedentResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const existing = await tx
      .select({ id: schema.pinnedPrecedent.id, createdAt: schema.pinnedPrecedent.createdAt })
      .from(schema.pinnedPrecedent)
      .where(
        and(
          eq(schema.pinnedPrecedent.decisionId, input.decisionId),
          eq(schema.pinnedPrecedent.court, input.court as CourtSource),
          input.matterId
            ? eq(schema.pinnedPrecedent.matterId, input.matterId)
            : isNull(schema.pinnedPrecedent.matterId),
          isNull(schema.pinnedPrecedent.deletedAt),
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      await writeAuditEvent(tx, {
        actorUserId: actor.userId,
        action: "kararlar.pin_precedent",
        resourceType: "pinned_precedent",
        resourceId: existing[0].id,
        metadata: {
          decisionId: input.decisionId,
          court: input.court,
          matterId: input.matterId,
          idempotent: true,
          ...(auditCtx
            ? {
                tool: auditCtx.toolName,
                dataClass: auditCtx.dataClass,
                paramsHash: await paramsHash(auditCtx.toolParams),
              }
            : {}),
        },
      });
      return {
        id: existing[0].id,
        pinned: true as const,
        createdAt: existing[0].createdAt.toISOString(),
      };
    }

    const [row] = await tx
      .insert(schema.pinnedPrecedent)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId ?? null,
        decisionId: input.decisionId,
        court: input.court as CourtSource,
        daire: input.daire ?? null,
        date: input.date ?? null,
        esasNo: input.esasNo ?? null,
        kararNo: input.kararNo ?? null,
        snippet: input.snippet,
        sourceUrl: input.sourceUrl ?? null,
        pinnedByUserId: actor.userId,
      })
      .returning({
        id: schema.pinnedPrecedent.id,
        createdAt: schema.pinnedPrecedent.createdAt,
      });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "kararlar.pin_precedent",
      resourceType: "pinned_precedent",
      resourceId: row.id,
      metadata: {
        decisionId: input.decisionId,
        court: input.court,
        matterId: input.matterId,
        ...(auditCtx
          ? {
              tool: auditCtx.toolName,
              dataClass: auditCtx.dataClass,
              paramsHash: await paramsHash(auditCtx.toolParams),
            }
          : {}),
      },
    });

    return {
      id: row.id,
      pinned: true as const,
      createdAt: row.createdAt.toISOString(),
    };
  });
}

// --- List pinned precedents ---

function toPinnedPrecedent(row: typeof schema.pinnedPrecedent.$inferSelect): PinnedPrecedent {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId ?? undefined,
    decisionId: row.decisionId,
    court: row.court as CourtSource,
    daire: row.daire ?? undefined,
    date: row.date ?? undefined,
    esasNo: row.esasNo ?? undefined,
    kararNo: row.kararNo ?? undefined,
    snippet: row.snippet,
    sourceUrl: row.sourceUrl ?? undefined,
    pinnedByUserId: row.pinnedByUserId,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listPinned(
  actor: ActorContext,
  input: { limit: number; cursor?: string; matterId?: string; court?: string },
): Promise<KararlarListPinnedResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.pinnedPrecedent.deletedAt),
      input.matterId ? eq(schema.pinnedPrecedent.matterId, input.matterId) : undefined,
      input.court ? eq(schema.pinnedPrecedent.court, input.court as CourtSource) : undefined,
      cursor ? lt(schema.pinnedPrecedent.createdAt, cursor) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.pinnedPrecedent)
      .where(and(...filters))
      .orderBy(desc(schema.pinnedPrecedent.createdAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toPinnedPrecedent);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.createdAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

// --- Unpin precedent ---

export async function unpinPrecedent(
  actor: ActorContext,
  id: string,
): Promise<KararlarUnpinPrecedentResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.pinnedPrecedent.legalHold })
      .from(schema.pinnedPrecedent)
      .where(and(eq(schema.pinnedPrecedent.id, id), isNull(schema.pinnedPrecedent.deletedAt)))
      .limit(1);

    if (!existing) {
      throw notFound("pinned_precedent");
    }
    if (existing.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "pinned_precedent is under legal hold",
        undefined,
        409,
      );
    }

    await tx
      .update(schema.pinnedPrecedent)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.pinnedPrecedent.id, id));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "kararlar.unpin_precedent",
      resourceType: "pinned_precedent",
      resourceId: id,
    });

    return { deleted: true as const };
  });
}

// --- Parsers ---

export function parseListPinned(input: unknown): {
  limit: number;
  cursor?: string;
  matterId?: string;
  court?: string;
} {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    matterId: cleanString(body.matterId),
    court: cleanString(body.court),
  };
}
