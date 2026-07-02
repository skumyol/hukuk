import type {
  ClientCreateRequest,
  ClientCreateResponse,
  ClientListRequest,
  ClientListResponse,
  CourtFileAddRequest,
  CourtFileAddResponse,
  CourtFileListRequest,
  CourtFileListResponse,
  DeadlineAddRequest,
  DeadlineAddResponse,
  DeadlineListRequest,
  DeadlineListResponse,
  HearingAddRequest,
  HearingAddResponse,
  HearingListRequest,
  HearingListResponse,
  MatterCreateRequest,
  MatterCreateResponse,
  MatterListRequest,
  MatterListResponse,
  PartyAddRequest,
  PartyAddResponse,
  PartyListRequest,
  PartyListResponse,
  TaskCreateRequest,
  TaskCreateResponse,
  TaskListRequest,
  TaskListResponse,
} from "@hukukai/contracts";
import type {
  Client,
  ClientKind,
  CourtFile,
  Deadline,
  DeadlineConfirmation,
  DeadlineSource,
  Hearing,
  JudicialBranch,
  Matter,
  MatterKind,
  MatterStatus,
  Party,
  PartyRole,
  Task,
  TaskStatus,
} from "@hukukai/domain";
import { and, asc, desc, eq, gte, ilike, isNull, lt, lte } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

const CLIENT_KINDS = new Set<ClientKind>(["person", "organization"]);
const MATTER_KINDS = new Set<MatterKind>(["litigation", "advisory", "mediation", "enforcement"]);
const MATTER_STATUSES = new Set<MatterStatus>(["open", "waiting", "closed", "archived"]);
const PARTY_ROLES = new Set<PartyRole>([
  "davaci",
  "davali",
  "vekil",
  "muvekkil",
  "ucuncu_kisi",
  "tanik",
  "bilirkisi",
]);
const JUDICIAL_BRANCHES = new Set<JudicialBranch>([
  "hukuk",
  "ceza",
  "idare",
  "vergi",
  "icra",
  "anayasa",
  "bolge_adliye",
  "yargitay",
  "danistay",
]);
const DEADLINE_SOURCES = new Set<DeadlineSource>(["manual", "uyap", "uets", "ai_suggested"]);
const DEADLINE_CONFIRMATIONS = new Set<DeadlineConfirmation>(["confirmed", "needs_review"]);
const TASK_STATUSES = new Set<TaskStatus>(["todo", "in_progress", "blocked", "done", "cancelled"]);
const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

type ActorContext = {
  tenantId: string;
  userId: string;
};

type ClientRow = typeof schema.client.$inferSelect;
type MatterRow = typeof schema.matter.$inferSelect;
type PartyRow = typeof schema.party.$inferSelect;
type CourtFileRow = typeof schema.courtFile.$inferSelect;
type HearingRow = typeof schema.hearing.$inferSelect;
type DeadlineRow = typeof schema.deadline.$inferSelect;
type TaskRow = typeof schema.task.$inferSelect;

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

function requiredIsoDateTime(value: unknown, field: string): string {
  const cleaned = requiredString(value, field);
  if (Number.isNaN(Date.parse(cleaned))) {
    throw validation(`${field} must be an ISO date`, [field]);
  }
  return cleaned;
}

function listLimit(value: unknown): number {
  if (value === undefined || value === null) return DEFAULT_LIMIT;
  const numeric = Number(value);
  if (!Number.isInteger(numeric) || numeric < 1) {
    throw validation("limit must be a positive integer", ["limit"]);
  }
  return Math.min(numeric, MAX_LIMIT);
}

function optionalInteger(value: unknown, field: string): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const numeric = Number(value);
  if (!Number.isInteger(numeric)) {
    throw validation(`${field} must be an integer`, [field]);
  }
  return numeric;
}

function cursorDate(value: unknown): Date | undefined {
  const cleaned = cleanString(value);
  if (!cleaned) return undefined;
  const parsed = new Date(cleaned);
  if (Number.isNaN(parsed.getTime())) {
    throw validation("cursor must be an ISO date", ["cursor"]);
  }
  return parsed;
}

function toClient(row: ClientRow): Client {
  return {
    id: row.id,
    tenantId: row.tenantId,
    kind: row.kind,
    displayName: row.displayName,
    email: row.email ?? undefined,
    phone: row.phone ?? undefined,
    address: row.address ?? undefined,
    notes: row.notes ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toMatter(row: MatterRow): Matter {
  return {
    id: row.id,
    tenantId: row.tenantId,
    clientId: row.clientId,
    title: row.title,
    kind: row.kind,
    status: row.status,
    ownerUserId: row.ownerUserId ?? undefined,
    openedOn: row.openedOn ?? undefined,
    referenceCode: row.referenceCode ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toParty(row: PartyRow): Party {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    role: row.role,
    displayName: row.displayName,
    isClient: row.isClient,
    clientId: row.clientId ?? undefined,
    contact: row.contact ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toCourtFile(row: CourtFileRow): CourtFile {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    esasNo: row.esasNo ?? undefined,
    kararNo: row.kararNo ?? undefined,
    courtName: row.courtName ?? undefined,
    courtUnit: row.courtUnit ?? undefined,
    branch: row.branch ?? undefined,
    uyapFileRef: row.uyapFileRef ?? undefined,
    openedOn: row.openedOn ?? undefined,
    status: row.status ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toHearing(row: HearingRow): Hearing {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    courtFileId: row.courtFileId ?? undefined,
    scheduledAt: row.scheduledAt.toISOString(),
    location: row.location ?? undefined,
    kind: row.kind ?? undefined,
    outcome: row.outcome ?? undefined,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toDeadline(row: DeadlineRow): Deadline {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    label: row.label,
    dueAt: row.dueAt.toISOString(),
    basis: row.basis ?? undefined,
    source: row.source,
    confirmation: row.confirmation,
    completedAt: row.completedAt?.toISOString(),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId ?? undefined,
    title: row.title,
    status: row.status,
    assigneeUserId: row.assigneeUserId ?? undefined,
    dueAt: row.dueAt?.toISOString(),
    priority: row.priority,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function deadlineConfirmationForSource(source: DeadlineSource): DeadlineConfirmation {
  return source === "manual" ? "confirmed" : "needs_review";
}

export function parseClientCreate(input: unknown): ClientCreateRequest {
  const body = input as Record<string, unknown>;
  const kind = body.kind;
  if (!CLIENT_KINDS.has(kind as ClientKind)) {
    throw validation("kind must be person or organization", ["kind"]);
  }

  return {
    kind: kind as ClientKind,
    displayName: requiredString(body.displayName, "displayName"),
    vkn: cleanString(body.vkn),
    email: cleanString(body.email),
    phone: cleanString(body.phone),
    address: cleanString(body.address),
    notes: cleanString(body.notes),
  };
}

export function parseMatterCreate(input: unknown): MatterCreateRequest {
  const body = input as Record<string, unknown>;
  const kind = body.kind;
  if (!MATTER_KINDS.has(kind as MatterKind)) {
    throw validation("kind is invalid", ["kind"]);
  }

  return {
    clientId: requiredString(body.clientId, "clientId"),
    title: requiredString(body.title, "title"),
    kind: kind as MatterKind,
    referenceCode: cleanString(body.referenceCode),
    ownerUserId: cleanString(body.ownerUserId),
    openedOn: optionalDate(body.openedOn, "openedOn"),
  };
}

export function parsePartyAdd(input: unknown): PartyAddRequest {
  const body = input as Record<string, unknown>;
  const role = cleanString(body.role);
  if (!role || !PARTY_ROLES.has(role as PartyRole)) {
    throw validation("role is invalid", ["role"]);
  }

  const isClient = body.isClient === true || body.isClient === "true";
  const clientId = cleanString(body.clientId);
  if (isClient && !clientId) {
    throw validation("clientId is required when isClient is true", ["clientId"]);
  }

  return {
    matterId: requiredString(body.matterId, "matterId"),
    role: role as PartyRole,
    displayName: requiredString(body.displayName, "displayName"),
    isClient,
    clientId,
    vkn: cleanString(body.vkn),
    contact: cleanString(body.contact),
  };
}

export function parseCourtFileAdd(input: unknown): CourtFileAddRequest {
  const body = input as Record<string, unknown>;
  const branch = cleanString(body.branch);
  if (branch && !JUDICIAL_BRANCHES.has(branch as JudicialBranch)) {
    throw validation("branch is invalid", ["branch"]);
  }

  return {
    matterId: requiredString(body.matterId, "matterId"),
    esasNo: cleanString(body.esasNo),
    kararNo: cleanString(body.kararNo),
    courtName: cleanString(body.courtName),
    courtUnit: cleanString(body.courtUnit),
    branch: branch as JudicialBranch | undefined,
    uyapFileRef: cleanString(body.uyapFileRef),
    openedOn: optionalDate(body.openedOn, "openedOn"),
    status: cleanString(body.status),
  };
}

export function parseHearingAdd(input: unknown): HearingAddRequest {
  const body = input as Record<string, unknown>;
  return {
    matterId: requiredString(body.matterId, "matterId"),
    courtFileId: cleanString(body.courtFileId),
    scheduledAt: requiredIsoDateTime(body.scheduledAt, "scheduledAt"),
    location: cleanString(body.location),
    kind: cleanString(body.kind),
  };
}

export function parseDeadlineAdd(input: unknown): DeadlineAddRequest {
  const body = input as Record<string, unknown>;
  const source = cleanString(body.source) ?? "manual";
  if (!DEADLINE_SOURCES.has(source as DeadlineSource)) {
    throw validation("source is invalid", ["source"]);
  }

  return {
    matterId: requiredString(body.matterId, "matterId"),
    label: requiredString(body.label, "label"),
    dueAt: requiredIsoDateTime(body.dueAt, "dueAt"),
    basis: cleanString(body.basis),
    source: source as DeadlineSource,
  };
}

export function parseTaskCreate(input: unknown): TaskCreateRequest {
  const body = input as Record<string, unknown>;
  const priority = optionalInteger(body.priority, "priority");
  if (priority !== undefined && (priority < -10 || priority > 10)) {
    throw validation("priority must be between -10 and 10", ["priority"]);
  }

  return {
    matterId: cleanString(body.matterId),
    title: requiredString(body.title, "title"),
    assigneeUserId: cleanString(body.assigneeUserId),
    dueAt: optionalDate(body.dueAt, "dueAt"),
    priority,
  };
}

export function parseClientList(
  input: unknown,
): Required<Pick<ClientListRequest, "limit">> & Pick<ClientListRequest, "cursor" | "q"> {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
  };
}

export function parseMatterList(
  input: unknown,
): Required<Pick<MatterListRequest, "limit">> &
  Pick<MatterListRequest, "cursor" | "q" | "status" | "ownerUserId" | "kind"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const status = cleanString(body.status);
  const kind = cleanString(body.kind);

  if (status && !MATTER_STATUSES.has(status as MatterStatus)) {
    throw validation("status is invalid", ["status"]);
  }
  if (kind && !MATTER_KINDS.has(kind as MatterKind)) {
    throw validation("kind is invalid", ["kind"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    status: status as MatterStatus | undefined,
    ownerUserId: cleanString(body.ownerUserId),
    kind: kind as MatterKind | undefined,
  };
}

export function parsePartyList(
  input: unknown,
): Required<Pick<PartyListRequest, "limit">> &
  Pick<PartyListRequest, "cursor" | "q" | "matterId" | "role" | "clientId"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const role = cleanString(body.role);
  if (role && !PARTY_ROLES.has(role as PartyRole)) {
    throw validation("role is invalid", ["role"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    matterId: cleanString(body.matterId),
    role: role as PartyRole | undefined,
    clientId: cleanString(body.clientId),
  };
}

export function parseCourtFileList(
  input: unknown,
): Required<Pick<CourtFileListRequest, "limit">> &
  Pick<CourtFileListRequest, "cursor" | "q" | "matterId" | "branch"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const branch = cleanString(body.branch);
  if (branch && !JUDICIAL_BRANCHES.has(branch as JudicialBranch)) {
    throw validation("branch is invalid", ["branch"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    matterId: cleanString(body.matterId),
    branch: branch as JudicialBranch | undefined,
  };
}

export function parseHearingList(
  input: unknown,
): Required<Pick<HearingListRequest, "limit">> &
  Pick<HearingListRequest, "cursor" | "matterId" | "fromAt" | "toAt"> {
  const body = (input ?? {}) as Record<string, unknown>;
  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    matterId: cleanString(body.matterId),
    fromAt: optionalDate(body.fromAt, "fromAt"),
    toAt: optionalDate(body.toAt, "toAt"),
  };
}

export function parseDeadlineList(
  input: unknown,
): Required<Pick<DeadlineListRequest, "limit">> &
  Pick<
    DeadlineListRequest,
    "cursor" | "q" | "matterId" | "dueBefore" | "onlyOpen" | "confirmation"
  > {
  const body = (input ?? {}) as Record<string, unknown>;
  const confirmation = cleanString(body.confirmation);
  if (confirmation && !DEADLINE_CONFIRMATIONS.has(confirmation as DeadlineConfirmation)) {
    throw validation("confirmation is invalid", ["confirmation"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    matterId: cleanString(body.matterId),
    dueBefore: optionalDate(body.dueBefore, "dueBefore"),
    onlyOpen: body.onlyOpen === "true" || body.onlyOpen === true,
    confirmation: confirmation as DeadlineConfirmation | undefined,
  };
}

export function parseTaskList(
  input: unknown,
): Required<Pick<TaskListRequest, "limit">> &
  Pick<TaskListRequest, "cursor" | "q" | "assigneeUserId" | "status" | "matterId"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const status = cleanString(body.status);
  if (status && !TASK_STATUSES.has(status as TaskStatus)) {
    throw validation("status is invalid", ["status"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    assigneeUserId: cleanString(body.assigneeUserId),
    status: status as TaskStatus | undefined,
    matterId: cleanString(body.matterId),
  };
}

export async function createClient(
  actor: ActorContext,
  input: ClientCreateRequest,
): Promise<ClientCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(schema.client)
      .values({
        tenantId: actor.tenantId,
        kind: input.kind,
        displayName: input.displayName,
        vkn: input.vkn,
        email: input.email,
        phone: input.phone,
        address: input.address,
        notes: input.notes,
      })
      .returning({ id: schema.client.id, createdAt: schema.client.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "client.create",
      resourceType: "client",
      resourceId: row.id,
      metadata: { displayName: input.displayName, kind: input.kind },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listClients(
  actor: ActorContext,
  input: ReturnType<typeof parseClientList>,
): Promise<ClientListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.client.deletedAt),
      cursor ? lt(schema.client.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.client.displayName, `%${input.q}%`) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.client)
      .where(and(...filters))
      .orderBy(desc(schema.client.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toClient);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

async function ensureClientExists(tx: Tx, clientId: string): Promise<void> {
  const rows = await tx
    .select({ id: schema.client.id })
    .from(schema.client)
    .where(and(eq(schema.client.id, clientId), isNull(schema.client.deletedAt)))
    .limit(1);

  if (rows.length === 0) {
    throw notFound("client");
  }
}

async function ensureMatterExists(tx: Tx, matterId: string): Promise<void> {
  const rows = await tx
    .select({ id: schema.matter.id })
    .from(schema.matter)
    .where(and(eq(schema.matter.id, matterId), isNull(schema.matter.deletedAt)))
    .limit(1);

  if (rows.length === 0) {
    throw notFound("matter");
  }
}

async function ensureUserExists(tx: Tx, userId: string): Promise<void> {
  const rows = await tx
    .select({ id: schema.appUser.id })
    .from(schema.appUser)
    .where(
      and(
        eq(schema.appUser.id, userId),
        eq(schema.appUser.isActive, true),
        isNull(schema.appUser.deletedAt),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    throw notFound("user");
  }
}

async function ensureCourtFileBelongsToMatter(
  tx: Tx,
  courtFileId: string,
  matterId: string,
): Promise<void> {
  const rows = await tx
    .select({ id: schema.courtFile.id })
    .from(schema.courtFile)
    .where(
      and(
        eq(schema.courtFile.id, courtFileId),
        eq(schema.courtFile.matterId, matterId),
        isNull(schema.courtFile.deletedAt),
      ),
    )
    .limit(1);

  if (rows.length === 0) {
    throw notFound("courtFile");
  }
}

export async function createMatter(
  actor: ActorContext,
  input: MatterCreateRequest,
): Promise<MatterCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureClientExists(tx, input.clientId);

    const [row] = await tx
      .insert(schema.matter)
      .values({
        tenantId: actor.tenantId,
        clientId: input.clientId,
        title: input.title,
        kind: input.kind,
        referenceCode: input.referenceCode,
        ownerUserId: input.ownerUserId,
        openedOn: input.openedOn,
      })
      .returning({ id: schema.matter.id, createdAt: schema.matter.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "matter.create",
      resourceType: "matter",
      resourceId: row.id,
      metadata: { clientId: input.clientId, title: input.title, kind: input.kind },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listMatters(
  actor: ActorContext,
  input: ReturnType<typeof parseMatterList>,
): Promise<MatterListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.matter.deletedAt),
      cursor ? lt(schema.matter.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.matter.title, `%${input.q}%`) : undefined,
      input.status ? eq(schema.matter.status, input.status) : undefined,
      input.ownerUserId ? eq(schema.matter.ownerUserId, input.ownerUserId) : undefined,
      input.kind ? eq(schema.matter.kind, input.kind) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.matter)
      .where(and(...filters))
      .orderBy(desc(schema.matter.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toMatter);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function addParty(
  actor: ActorContext,
  input: PartyAddRequest,
): Promise<PartyAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);
    if (input.clientId) {
      await ensureClientExists(tx, input.clientId);
    }

    const [row] = await tx
      .insert(schema.party)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        role: input.role,
        displayName: input.displayName,
        isClient: input.isClient ?? false,
        clientId: input.clientId,
        vkn: input.vkn,
        contact: input.contact,
      })
      .returning({ id: schema.party.id, createdAt: schema.party.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "party.add",
      resourceType: "party",
      resourceId: row.id,
      metadata: { matterId: input.matterId, role: input.role, isClient: input.isClient ?? false },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listParties(
  actor: ActorContext,
  input: ReturnType<typeof parsePartyList>,
): Promise<PartyListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.party.deletedAt),
      cursor ? lt(schema.party.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.party.displayName, `%${input.q}%`) : undefined,
      input.matterId ? eq(schema.party.matterId, input.matterId) : undefined,
      input.role ? eq(schema.party.role, input.role) : undefined,
      input.clientId ? eq(schema.party.clientId, input.clientId) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.party)
      .where(and(...filters))
      .orderBy(desc(schema.party.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toParty);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function addCourtFile(
  actor: ActorContext,
  input: CourtFileAddRequest,
): Promise<CourtFileAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);

    const [row] = await tx
      .insert(schema.courtFile)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        esasNo: input.esasNo,
        kararNo: input.kararNo,
        courtName: input.courtName,
        courtUnit: input.courtUnit,
        branch: input.branch,
        uyapFileRef: input.uyapFileRef,
        openedOn: input.openedOn,
        status: input.status,
      })
      .returning({ id: schema.courtFile.id, createdAt: schema.courtFile.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "courtFile.add",
      resourceType: "courtFile",
      resourceId: row.id,
      metadata: { matterId: input.matterId, esasNo: input.esasNo, branch: input.branch },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listCourtFiles(
  actor: ActorContext,
  input: ReturnType<typeof parseCourtFileList>,
): Promise<CourtFileListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.courtFile.deletedAt),
      cursor ? lt(schema.courtFile.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.courtFile.courtName, `%${input.q}%`) : undefined,
      input.matterId ? eq(schema.courtFile.matterId, input.matterId) : undefined,
      input.branch ? eq(schema.courtFile.branch, input.branch) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.courtFile)
      .where(and(...filters))
      .orderBy(desc(schema.courtFile.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toCourtFile);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function addHearing(
  actor: ActorContext,
  input: HearingAddRequest,
): Promise<HearingAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);
    if (input.courtFileId) {
      await ensureCourtFileBelongsToMatter(tx, input.courtFileId, input.matterId);
    }

    const [row] = await tx
      .insert(schema.hearing)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        courtFileId: input.courtFileId,
        scheduledAt: new Date(input.scheduledAt),
        location: input.location,
        kind: input.kind,
        source: "manual",
      })
      .returning({ id: schema.hearing.id, createdAt: schema.hearing.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "hearing.add",
      resourceType: "hearing",
      resourceId: row.id,
      metadata: { matterId: input.matterId, scheduledAt: input.scheduledAt },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listHearings(
  actor: ActorContext,
  input: ReturnType<typeof parseHearingList>,
): Promise<HearingListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.hearing.deletedAt),
      cursor ? lt(schema.hearing.scheduledAt, cursor) : undefined,
      input.matterId ? eq(schema.hearing.matterId, input.matterId) : undefined,
      input.fromAt ? gte(schema.hearing.scheduledAt, new Date(input.fromAt)) : undefined,
      input.toAt ? lte(schema.hearing.scheduledAt, new Date(input.toAt)) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.hearing)
      .where(and(...filters))
      .orderBy(desc(schema.hearing.scheduledAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toHearing);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.scheduledAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function addDeadline(
  actor: ActorContext,
  input: DeadlineAddRequest,
): Promise<DeadlineAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);

    const source = input.source ?? "manual";
    const confirmation = deadlineConfirmationForSource(source);
    const [row] = await tx
      .insert(schema.deadline)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        label: input.label,
        dueAt: new Date(input.dueAt),
        basis: input.basis,
        source,
        confirmation,
        createdByUserId: actor.userId,
      })
      .returning({ id: schema.deadline.id, confirmation: schema.deadline.confirmation });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.add",
      resourceType: "deadline",
      resourceId: row.id,
      metadata: { matterId: input.matterId, dueAt: input.dueAt, source },
    });

    return { id: row.id, confirmation: row.confirmation };
  });
}

export async function listDeadlines(
  actor: ActorContext,
  input: ReturnType<typeof parseDeadlineList>,
): Promise<DeadlineListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.deadline.deletedAt),
      cursor ? lt(schema.deadline.dueAt, cursor) : undefined,
      input.q ? ilike(schema.deadline.label, `%${input.q}%`) : undefined,
      input.matterId ? eq(schema.deadline.matterId, input.matterId) : undefined,
      input.dueBefore ? lte(schema.deadline.dueAt, new Date(input.dueBefore)) : undefined,
      input.onlyOpen ? isNull(schema.deadline.completedAt) : undefined,
      input.confirmation ? eq(schema.deadline.confirmation, input.confirmation) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.deadline)
      .where(and(...filters))
      .orderBy(asc(schema.deadline.dueAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toDeadline);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.dueAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

export async function createTask(
  actor: ActorContext,
  input: TaskCreateRequest,
): Promise<TaskCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    if (input.matterId) {
      await ensureMatterExists(tx, input.matterId);
    }
    if (input.assigneeUserId) {
      await ensureUserExists(tx, input.assigneeUserId);
    }

    const [row] = await tx
      .insert(schema.task)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        title: input.title,
        assigneeUserId: input.assigneeUserId,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
        priority: input.priority ?? 0,
      })
      .returning({ id: schema.task.id, createdAt: schema.task.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "task.create",
      resourceType: "task",
      resourceId: row.id,
      metadata: { matterId: input.matterId, assigneeUserId: input.assigneeUserId },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listTasks(
  actor: ActorContext,
  input: ReturnType<typeof parseTaskList>,
): Promise<TaskListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.task.deletedAt),
      cursor ? lt(schema.task.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.task.title, `%${input.q}%`) : undefined,
      input.assigneeUserId ? eq(schema.task.assigneeUserId, input.assigneeUserId) : undefined,
      input.status ? eq(schema.task.status, input.status) : undefined,
      input.matterId ? eq(schema.task.matterId, input.matterId) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.task)
      .where(and(...filters))
      .orderBy(desc(schema.task.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toTask);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}
