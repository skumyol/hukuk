import type {
  LedgerAccountCreateRequest,
  LedgerAccountCreateResponse,
  LedgerAccountListRequest,
  LedgerAccountListResponse,
  LedgerBalanceResponse,
  LedgerEntryAddRequest,
  LedgerEntryAddResponse,
  LedgerEntryListRequest,
  LedgerEntryListResponse,
} from "@hukukai/contracts";
import type { LedgerAccount, LedgerEntry, LedgerEntryType } from "@hukukai/domain";
import { and, desc, eq, inArray, isNull, lt, sql } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

const LEDGER_ENTRY_TYPES = new Set<LedgerEntryType>([
  "fee",
  "expense",
  "collection",
  "adjustment",
  "reversal",
]);
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

type ActorContext = {
  tenantId: string;
  userId: string;
};

type LedgerAccountRow = typeof schema.ledgerAccount.$inferSelect;
type LedgerEntryRow = typeof schema.ledgerEntry.$inferSelect;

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

function optionalDate(value: unknown, field: string): string | undefined {
  const cleaned = cleanString(value);
  if (!cleaned) return undefined;
  if (Number.isNaN(Date.parse(cleaned))) {
    throw validation(`${field} must be an ISO date`, [field]);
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

function toLedgerAccount(row: LedgerAccountRow): LedgerAccount {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId ?? undefined,
    clientId: row.clientId ?? undefined,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toLedgerEntry(row: LedgerEntryRow): LedgerEntry {
  return {
    id: row.id,
    tenantId: row.tenantId,
    accountId: row.accountId,
    entryType: row.entryType,
    amountKurus: Number(row.amountKurus),
    currency: row.currency,
    occurredAt: row.occurredAt.toISOString(),
    valueDate: row.valueDate ?? undefined,
    sourceRef: row.sourceRef ?? undefined,
    memo: row.memo ?? undefined,
    createdByUserId: row.createdByUserId ?? undefined,
    reversalOfId: row.reversalOfId ?? undefined,
    createdAt: row.createdAt.toISOString(),
  };
}

// --- Parsers ---

export function parseLedgerAccountCreate(input: unknown): LedgerAccountCreateRequest {
  const body = input as Record<string, unknown>;
  return {
    matterId: cleanString(body.matterId),
    clientId: cleanString(body.clientId),
    name: requiredString(body.name, "name"),
  };
}

export function parseLedgerAccountList(
  input: unknown,
): Required<Pick<LedgerAccountListRequest, "limit">> &
  Pick<LedgerAccountListRequest, "cursor" | "matterId" | "clientId"> {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    matterId: cleanString(body.matterId),
    clientId: cleanString(body.clientId),
  };
}

export function parseLedgerEntryAdd(input: unknown): LedgerEntryAddRequest {
  const body = input as Record<string, unknown>;
  const entryType = requiredString(body.entryType, "entryType");
  if (!LEDGER_ENTRY_TYPES.has(entryType as LedgerEntryType)) {
    throw validation("entryType is invalid", ["entryType"]);
  }

  const amountKurus = Number(body.amountKurus);
  if (!Number.isInteger(amountKurus)) {
    throw validation("amountKurus must be an integer (kuruş)", ["amountKurus"]);
  }
  if (amountKurus === 0) {
    throw validation("amountKurus must be non-zero", ["amountKurus"]);
  }

  return {
    accountId: requiredString(body.accountId, "accountId"),
    entryType: entryType as LedgerEntryType,
    amountKurus,
    memo: cleanString(body.memo),
    valueDate: optionalDate(body.valueDate, "valueDate"),
    sourceRef: cleanString(body.sourceRef),
  };
}

export function parseLedgerEntryList(
  input: unknown,
): Required<Pick<LedgerEntryListRequest, "limit">> &
  Pick<LedgerEntryListRequest, "cursor" | "accountId" | "matterId" | "entryType"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const entryType = cleanString(body.entryType);
  if (entryType && !LEDGER_ENTRY_TYPES.has(entryType as LedgerEntryType)) {
    throw validation("entryType is invalid", ["entryType"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    accountId: cleanString(body.accountId),
    matterId: cleanString(body.matterId),
    entryType: entryType as LedgerEntryType | undefined,
  };
}

// --- CRUD ---

async function ensureLedgerAccountExists(tx: Tx, accountId: string): Promise<void> {
  const rows = await tx
    .select({ id: schema.ledgerAccount.id })
    .from(schema.ledgerAccount)
    .where(eq(schema.ledgerAccount.id, accountId))
    .limit(1);

  if (rows.length === 0) {
    throw notFound("ledger_account");
  }
}

export async function createLedgerAccount(
  actor: ActorContext,
  input: LedgerAccountCreateRequest,
): Promise<LedgerAccountCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    if (input.matterId) {
      const rows = await tx
        .select({ id: schema.matter.id })
        .from(schema.matter)
        .where(and(eq(schema.matter.id, input.matterId), isNull(schema.matter.deletedAt)))
        .limit(1);
      if (rows.length === 0) throw notFound("matter");
    }

    const [row] = await tx
      .insert(schema.ledgerAccount)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId ?? null,
        clientId: input.clientId ?? null,
        name: input.name,
      })
      .returning({ id: schema.ledgerAccount.id, createdAt: schema.ledgerAccount.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "ledger.account.create",
      resourceType: "ledger_account",
      resourceId: row.id,
      metadata: { name: input.name, matterId: input.matterId },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listLedgerAccounts(
  actor: ActorContext,
  input: ReturnType<typeof parseLedgerAccountList>,
): Promise<LedgerAccountListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      cursor ? lt(schema.ledgerAccount.updatedAt, cursor) : undefined,
      input.matterId ? eq(schema.ledgerAccount.matterId, input.matterId) : undefined,
      input.clientId ? eq(schema.ledgerAccount.clientId, input.clientId) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.ledgerAccount)
      .where(and(...filters))
      .orderBy(desc(schema.ledgerAccount.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toLedgerAccount);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function addLedgerEntry(
  actor: ActorContext,
  input: LedgerEntryAddRequest,
): Promise<LedgerEntryAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureLedgerAccountExists(tx, input.accountId);

    const [row] = await tx
      .insert(schema.ledgerEntry)
      .values({
        tenantId: actor.tenantId,
        accountId: input.accountId,
        entryType: input.entryType,
        amountKurus: input.amountKurus,
        currency: "TRY",
        memo: input.memo ?? null,
        valueDate: input.valueDate ?? null,
        sourceRef: input.sourceRef ?? null,
        createdByUserId: actor.userId,
      })
      .returning({ id: schema.ledgerEntry.id, createdAt: schema.ledgerEntry.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "ledger.entry.add",
      resourceType: "ledger_entry",
      resourceId: row.id,
      metadata: {
        accountId: input.accountId,
        entryType: input.entryType,
        amountKurus: input.amountKurus,
      },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listLedgerEntries(
  actor: ActorContext,
  input: ReturnType<typeof parseLedgerEntryList>,
): Promise<LedgerEntryListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      cursor ? lt(schema.ledgerEntry.occurredAt, cursor) : undefined,
      input.accountId ? eq(schema.ledgerEntry.accountId, input.accountId) : undefined,
      input.entryType ? eq(schema.ledgerEntry.entryType, input.entryType) : undefined,
    ].filter(Boolean);

    if (input.matterId && !input.accountId) {
      const accountRows = await tx
        .select({ id: schema.ledgerAccount.id })
        .from(schema.ledgerAccount)
        .where(eq(schema.ledgerAccount.matterId, input.matterId));

      if (accountRows.length === 0) {
        return { items: [], nextCursor: null };
      }

      const accountIds = accountRows.map((a) => a.id);
      filters.push(inArray(schema.ledgerEntry.accountId, accountIds));
    }

    const rows = await tx
      .select()
      .from(schema.ledgerEntry)
      .where(and(...filters))
      .orderBy(desc(schema.ledgerEntry.occurredAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toLedgerEntry);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.occurredAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function getLedgerBalance(
  actor: ActorContext,
  accountId: string,
): Promise<LedgerBalanceResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureLedgerAccountExists(tx, accountId);

    const rows = await tx
      .select({
        balance: sql<number>`coalesce(sum(${schema.ledgerEntry.amountKurus}), 0)`,
        count: sql<number>`count(*)::int`,
      })
      .from(schema.ledgerEntry)
      .where(eq(schema.ledgerEntry.accountId, accountId));

    return {
      accountId,
      balanceKurus: Number(rows[0]?.balance ?? 0),
      currency: "TRY",
      entryCount: Number(rows[0]?.count ?? 0),
    };
  });
}
