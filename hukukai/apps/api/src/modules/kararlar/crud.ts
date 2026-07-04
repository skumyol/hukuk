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
import type { CourtSource, PinnedPrecedent } from "@hukukai/domain";
import { and, desc, eq, isNull } from "drizzle-orm";
import { withTenantContext, schema } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import { getYargiMcpClient, type SearchParams } from "./yargi-mcp-client";
import { searchMevzuat } from "./mevzuat-provider";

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

function listLimit(value: unknown): number {
  if (value === undefined || value === null) return DEFAULT_LIMIT;
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) return DEFAULT_LIMIT;
  return Math.min(numeric, MAX_LIMIT);
}

// --- Search decisions (Yargı MCP) ---

export async function searchDecisions(
  input: KararlarSearchRequest,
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

  try {
    const result = await client.search(params);
    return {
      items: result.items,
      total: result.total,
      page: input.page ?? 1,
    };
  } catch (err) {
    // Graceful failure — return empty rather than crashing
    console.error("[kararlar] MCP search failed:", err);
    return { items: [], total: 0, page: input.page ?? 1 };
  }
}

// --- Get full decision text ---

export async function getDecision(
  input: KararlarGetDecisionRequest,
): Promise<KararlarGetDecisionResponse> {
  const client = getYargiMcpClient();
  return client.getDecision({
    decisionId: input.decisionId,
    court: input.court as CourtSource,
  });
}

// --- Search mevzuat ---

export async function searchMevzuatHandler(
  input: KararlarSearchMevzuatRequest,
): Promise<KararlarSearchMevzuatResponse> {
  return searchMevzuat({
    kanun: input.kanun,
    madde: input.madde,
    query: input.query,
  });
}

// --- Pin precedent into tenant index ---

export async function pinPrecedent(
  actor: ActorContext,
  input: KararlarPinPrecedentRequest,
): Promise<KararlarPinPrecedentResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    // Check if already pinned (idempotent)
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
        ),
      )
      .limit(1);

    if (existing.length > 0) {
      return {
        id: existing[0].id,
        pinned: true as const,
        createdAt: existing[0].createdAt.toISOString(),
      };
    }

    // Insert new pinned precedent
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
    const filters = [
      input.matterId ? eq(schema.pinnedPrecedent.matterId, input.matterId) : undefined,
      input.court ? eq(schema.pinnedPrecedent.court, input.court as CourtSource) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.pinnedPrecedent)
      .where(and(...filters))
      .orderBy(desc(schema.pinnedPrecedent.createdAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toPinnedPrecedent);
    const nextCursor =
      rows.length > input.limit
        ? (rows[input.limit - 1]?.createdAt.toISOString() ?? null)
        : null;

    return { items, nextCursor };
  });
}

// --- Unpin precedent ---

export async function unpinPrecedent(
  actor: ActorContext,
  id: string,
): Promise<KararlarUnpinPrecedentResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .delete(schema.pinnedPrecedent)
      .where(eq(schema.pinnedPrecedent.id, id))
      .returning({ id: schema.pinnedPrecedent.id });

    if (!row) {
      throw notFound("pinned_precedent");
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "kararlar.unpin_precedent",
      resourceType: "pinned_precedent",
      resourceId: row.id,
    });

    return { deleted: true as const };
  });
}

// --- Parsers ---

export function parseListPinned(
  input: unknown,
): { limit: number; cursor?: string; matterId?: string; court?: string } {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    matterId: cleanString(body.matterId),
    court: cleanString(body.court),
  };
}
