import type {
  ClientArchiveResponse,
  ClientCreateRequest,
  ClientCreateResponse,
  ClientGetResponse,
  ClientListRequest,
  ClientListResponse,
  ClientUpdateRequest,
  ClientUpdateResponse,
  CourtFileAddRequest,
  CourtFileAddResponse,
  CourtFileListRequest,
  CourtFileListResponse,
  CourtFileUpdateRequest,
  CourtFileUpdateResponse,
  DeadlineAddRequest,
  DeadlineAddResponse,
  DeadlineCompleteResponse,
  DeadlineConfirmResponse,
  DeadlineListRequest,
  DeadlineListResponse,
  DeadlineUpdateRequest,
  DeadlineUpdateResponse,
  HearingAddRequest,
  HearingAddResponse,
  HearingListRequest,
  HearingListResponse,
  HearingUpdateRequest,
  HearingUpdateResponse,
  InterimDecisionAddRequest,
  InterimDecisionAddResponse,
  MatterArchiveResponse,
  MatterAssignRequest,
  MatterAssignResponse,
  MatterCreateRequest,
  MatterCreateResponse,
  MatterGetResponse,
  MatterListRequest,
  MatterListResponse,
  MatterUpdateRequest,
  MatterUpdateResponse,
  NoteAddRequest,
  NoteAddResponse,
  NoteListRequest,
  NoteListResponse,
  PartyAddRequest,
  PartyAddResponse,
  PartyListRequest,
  PartyListResponse,
  PartyUpdateRequest,
  PartyUpdateResponse,
  RemoveResponse,
  TaskCreateRequest,
  TaskCreateResponse,
  TaskListRequest,
  TaskListResponse,
  TaskUpdateRequest,
  TaskUpdateResponse,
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
  Note,
  NoteType,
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
const NOTE_TYPES = new Set<NoteType>(["legal_source", "operational"]);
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
type NoteRow = typeof schema.note.$inferSelect;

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

function toNote(row: NoteRow): Note {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    authorUserId: row.authorUserId,
    type: row.type,
    body: row.body,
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

// --- Single-entity fetch ---

export async function getMatter(actor: ActorContext, matterId: string): Promise<MatterGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.matter)
      .where(and(eq(schema.matter.id, matterId), isNull(schema.matter.deletedAt)))
      .limit(1);

    if (!row) throw notFound("matter");
    return toMatter(row);
  });
}

// --- Matter update/remove ---

export function parseMatterUpdate(input: unknown): MatterUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: MatterUpdateRequest = {};

  const title = cleanString(body.title);
  if (title) result.title = title;

  const status = cleanString(body.status);
  if (status) {
    if (!MATTER_STATUSES.has(status as MatterStatus))
      throw validation("status is invalid", ["status"]);
    result.status = status as MatterStatus;
  }

  if (body.ownerUserId !== undefined) {
    result.ownerUserId = body.ownerUserId === null ? null : (cleanString(body.ownerUserId) ?? null);
  }

  if (body.referenceCode !== undefined) {
    result.referenceCode =
      body.referenceCode === null ? null : (cleanString(body.referenceCode) ?? null);
  }

  return result;
}

export async function updateMatter(
  actor: ActorContext,
  matterId: string,
  input: MatterUpdateRequest,
): Promise<MatterUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, matterId);

    const [row] = await tx
      .update(schema.matter)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(schema.matter.id, matterId))
      .returning({ updatedAt: schema.matter.updatedAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "matter.update",
      resourceType: "matter",
      resourceId: matterId,
      metadata: input as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

export async function removeMatter(actor: ActorContext, matterId: string): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, matterId);

    const [row] = await tx
      .select({ legalHold: schema.matter.legalHold })
      .from(schema.matter)
      .where(eq(schema.matter.id, matterId))
      .limit(1);

    if (row?.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "matter is under legal hold",
        undefined,
        409,
      );
    }

    await tx
      .update(schema.matter)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.matter.id, matterId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "matter.remove",
      resourceType: "matter",
      resourceId: matterId,
    });

    return { deleted: true };
  });
}

// --- Deadline update/remove ---

export function parseDeadlineUpdate(input: unknown): DeadlineUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: DeadlineUpdateRequest = {};

  const label = cleanString(body.label);
  if (label) result.label = label;

  if (body.dueAt !== undefined) {
    result.dueAt = requiredIsoDateTime(body.dueAt, "dueAt");
  }

  if (body.basis !== undefined) {
    result.basis = body.basis === null ? null : (cleanString(body.basis) ?? null);
  }

  if (body.completedAt !== undefined) {
    if (body.completedAt === null) {
      result.completedAt = null;
    } else {
      result.completedAt = requiredIsoDateTime(body.completedAt, "completedAt");
    }
  }

  return result;
}

export async function updateDeadline(
  actor: ActorContext,
  deadlineId: string,
  input: DeadlineUpdateRequest,
): Promise<DeadlineUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.deadline)
      .set({
        ...input,
        dueAt: input.dueAt ? new Date(input.dueAt) : undefined,
        completedAt:
          input.completedAt === null
            ? null
            : input.completedAt
              ? new Date(input.completedAt)
              : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.deadline.id, deadlineId), isNull(schema.deadline.deletedAt)))
      .returning({ updatedAt: schema.deadline.updatedAt });

    if (!row) throw notFound("deadline");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.update",
      resourceType: "deadline",
      resourceId: deadlineId,
      metadata: input as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

export async function removeDeadline(
  actor: ActorContext,
  deadlineId: string,
): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.deadline.legalHold })
      .from(schema.deadline)
      .where(and(eq(schema.deadline.id, deadlineId), isNull(schema.deadline.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("deadline");
    if (existing.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "deadline is under legal hold",
        undefined,
        409,
      );
    }

    await tx
      .update(schema.deadline)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.deadline.id, deadlineId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.remove",
      resourceType: "deadline",
      resourceId: deadlineId,
    });

    return { deleted: true };
  });
}

// --- Hearing update/remove ---

export function parseHearingUpdate(input: unknown): HearingUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: HearingUpdateRequest = {};

  if (body.location !== undefined) {
    result.location = body.location === null ? null : (cleanString(body.location) ?? null);
  }
  if (body.kind !== undefined) {
    result.kind = body.kind === null ? null : (cleanString(body.kind) ?? null);
  }
  if (body.outcome !== undefined) {
    result.outcome = body.outcome === null ? null : (cleanString(body.outcome) ?? null);
  }

  return result;
}

export async function updateHearing(
  actor: ActorContext,
  hearingId: string,
  input: HearingUpdateRequest,
): Promise<HearingUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.hearing)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(schema.hearing.id, hearingId), isNull(schema.hearing.deletedAt)))
      .returning({ updatedAt: schema.hearing.updatedAt });

    if (!row) throw notFound("hearing");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "hearing.update",
      resourceType: "hearing",
      resourceId: hearingId,
      metadata: input as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

export async function removeHearing(
  actor: ActorContext,
  hearingId: string,
): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.hearing.legalHold })
      .from(schema.hearing)
      .where(and(eq(schema.hearing.id, hearingId), isNull(schema.hearing.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("hearing");
    if (existing.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "hearing is under legal hold",
        undefined,
        409,
      );
    }

    await tx
      .update(schema.hearing)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.hearing.id, hearingId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "hearing.remove",
      resourceType: "hearing",
      resourceId: hearingId,
    });

    return { deleted: true };
  });
}

// --- Task update/remove ---

export function parseTaskUpdate(input: unknown): TaskUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: TaskUpdateRequest = {};

  const title = cleanString(body.title);
  if (title) result.title = title;

  const status = cleanString(body.status);
  if (status) {
    if (!TASK_STATUSES.has(status as TaskStatus)) throw validation("status is invalid", ["status"]);
    result.status = status as TaskStatus;
  }

  if (body.assigneeUserId !== undefined) {
    result.assigneeUserId =
      body.assigneeUserId === null ? null : (cleanString(body.assigneeUserId) ?? null);
  }

  if (body.dueAt !== undefined) {
    result.dueAt = body.dueAt === null ? null : (optionalDate(body.dueAt, "dueAt") ?? null);
  }

  if (body.priority !== undefined) {
    const priority = optionalInteger(body.priority, "priority");
    if (priority !== undefined && (priority < -10 || priority > 10)) {
      throw validation("priority must be between -10 and 10", ["priority"]);
    }
    result.priority = priority;
  }

  return result;
}

export async function updateTask(
  actor: ActorContext,
  taskId: string,
  input: TaskUpdateRequest,
): Promise<TaskUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.task)
      .set({
        ...input,
        dueAt: input.dueAt === null ? null : input.dueAt ? new Date(input.dueAt) : undefined,
        updatedAt: new Date(),
      })
      .where(and(eq(schema.task.id, taskId), isNull(schema.task.deletedAt)))
      .returning({ updatedAt: schema.task.updatedAt });

    if (!row) throw notFound("task");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "task.update",
      resourceType: "task",
      resourceId: taskId,
      metadata: input as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

export async function removeTask(actor: ActorContext, taskId: string): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.task.legalHold })
      .from(schema.task)
      .where(and(eq(schema.task.id, taskId), isNull(schema.task.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("task");
    if (existing.legalHold) {
      throw new ApiErrorException(ErrorCodes.CONFLICT, "task is under legal hold", undefined, 409);
    }

    await tx
      .update(schema.task)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.task.id, taskId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "task.remove",
      resourceType: "task",
      resourceId: taskId,
    });

    return { deleted: true };
  });
}

// --- Party remove ---

export async function removeParty(actor: ActorContext, partyId: string): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.party.legalHold })
      .from(schema.party)
      .where(and(eq(schema.party.id, partyId), isNull(schema.party.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("party");
    if (existing.legalHold) {
      throw new ApiErrorException(ErrorCodes.CONFLICT, "party is under legal hold", undefined, 409);
    }

    await tx
      .update(schema.party)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.party.id, partyId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "party.remove",
      resourceType: "party",
      resourceId: partyId,
    });

    return { deleted: true };
  });
}

// --- CourtFile remove ---

export async function removeCourtFile(
  actor: ActorContext,
  courtFileId: string,
): Promise<RemoveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.courtFile.legalHold })
      .from(schema.courtFile)
      .where(and(eq(schema.courtFile.id, courtFileId), isNull(schema.courtFile.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("courtFile");
    if (existing.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "courtFile is under legal hold",
        undefined,
        409,
      );
    }

    await tx
      .update(schema.courtFile)
      .set({ deletedAt: new Date(), updatedAt: new Date() })
      .where(eq(schema.courtFile.id, courtFileId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "courtFile.remove",
      resourceType: "courtFile",
      resourceId: courtFileId,
    });

    return { deleted: true };
  });
}

// --- Notes (SPEC-001 §6.5) ---

export function parseNoteAdd(input: unknown): NoteAddRequest {
  const body = input as Record<string, unknown>;
  const type = cleanString(body.type) ?? "legal_source";
  if (!NOTE_TYPES.has(type as NoteType)) {
    throw validation("type must be legal_source or operational", ["type"]);
  }

  return {
    matterId: requiredString(body.matterId, "matterId"),
    type: type as NoteType,
    body: requiredString(body.body, "body"),
  };
}

export function parseNoteList(
  input: unknown,
): Required<Pick<NoteListRequest, "limit">> &
  Pick<NoteListRequest, "cursor" | "q" | "matterId" | "type"> {
  const body = (input ?? {}) as Record<string, unknown>;
  const type = cleanString(body.type);
  if (type && !NOTE_TYPES.has(type as NoteType)) {
    throw validation("type is invalid", ["type"]);
  }

  return {
    limit: listLimit(body.limit),
    cursor: cleanString(body.cursor),
    q: cleanString(body.q),
    matterId: cleanString(body.matterId),
    type: type as NoteType | undefined,
  };
}

export async function addNote(
  actor: ActorContext,
  input: NoteAddRequest,
): Promise<NoteAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);

    const [row] = await tx
      .insert(schema.note)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        authorUserId: actor.userId,
        type: input.type,
        body: input.body,
      })
      .returning({ id: schema.note.id, createdAt: schema.note.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "note.add",
      resourceType: "note",
      resourceId: row.id,
      metadata: { matterId: input.matterId, type: input.type },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

export async function listNotes(
  actor: ActorContext,
  input: ReturnType<typeof parseNoteList>,
): Promise<NoteListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const cursor = cursorDate(input.cursor);
    const filters = [
      isNull(schema.note.deletedAt),
      cursor ? lt(schema.note.updatedAt, cursor) : undefined,
      input.q ? ilike(schema.note.body, `%${input.q}%`) : undefined,
      input.matterId ? eq(schema.note.matterId, input.matterId) : undefined,
      input.type ? eq(schema.note.type, input.type) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.note)
      .where(and(...filters))
      .orderBy(desc(schema.note.updatedAt))
      .limit(input.limit + 1);

    const items = rows.slice(0, input.limit).map(toNote);
    const nextCursor =
      rows.length > input.limit ? (rows[input.limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

// --- SPEC-002 §7.2: Client get/update/archive ---

export async function getClient(actor: ActorContext, clientId: string): Promise<ClientGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.client)
      .where(and(eq(schema.client.id, clientId), isNull(schema.client.deletedAt)))
      .limit(1);

    if (!row) throw notFound("client");
    return toClient(row);
  });
}

export function parseClientUpdate(input: unknown): ClientUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: ClientUpdateRequest = { id: requiredString(body.id, "id") };

  const displayName = cleanString(body.displayName);
  if (displayName) result.displayName = displayName;

  if (body.email !== undefined) {
    result.email = body.email === null ? null : (cleanString(body.email) ?? null);
  }

  if (body.phone !== undefined) {
    result.phone = body.phone === null ? null : (cleanString(body.phone) ?? null);
  }

  if (body.address !== undefined) {
    result.address = body.address === null ? null : (cleanString(body.address) ?? null);
  }

  if (body.notes !== undefined) {
    result.notes = body.notes === null ? null : (cleanString(body.notes) ?? null);
  }

  return result;
}

export async function updateClient(
  actor: ActorContext,
  clientId: string,
  input: ClientUpdateRequest,
): Promise<ClientUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureClientExists(tx, clientId);

    const { id: _id, ...patch } = input;
    const [row] = await tx
      .update(schema.client)
      .set({ ...patch, updatedAt: new Date() })
      .where(eq(schema.client.id, clientId))
      .returning({ updatedAt: schema.client.updatedAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "client.update",
      resourceType: "client",
      resourceId: clientId,
      metadata: patch as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

export async function archiveClient(
  actor: ActorContext,
  clientId: string,
): Promise<ClientArchiveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [existing] = await tx
      .select({ legalHold: schema.client.legalHold })
      .from(schema.client)
      .where(and(eq(schema.client.id, clientId), isNull(schema.client.deletedAt)))
      .limit(1);

    if (!existing) throw notFound("client");
    if (existing.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "client is under legal hold",
        undefined,
        409,
      );
    }

    const now = new Date();
    await tx
      .update(schema.client)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(schema.client.id, clientId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "client.archive",
      resourceType: "client",
      resourceId: clientId,
    });

    return { id: clientId, deletedAt: now.toISOString() };
  });
}

// --- SPEC-002 §7.3: Matter archive/assign ---

export async function archiveMatter(
  actor: ActorContext,
  matterId: string,
): Promise<MatterArchiveResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, matterId);

    const [row] = await tx
      .select({ legalHold: schema.matter.legalHold })
      .from(schema.matter)
      .where(eq(schema.matter.id, matterId))
      .limit(1);

    if (row?.legalHold) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        "matter is under legal hold",
        undefined,
        409,
      );
    }

    const now = new Date();
    await tx
      .update(schema.matter)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(schema.matter.id, matterId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "matter.archive",
      resourceType: "matter",
      resourceId: matterId,
    });

    return { id: matterId, deletedAt: now.toISOString() };
  });
}

export async function assignMatter(
  actor: ActorContext,
  input: MatterAssignRequest,
): Promise<MatterAssignResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);
    await ensureUserExists(tx, input.userId);

    await tx
      .insert(schema.matterAssignment)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        userId: input.userId,
        roleOnMatter: input.roleOnMatter,
      })
      .onConflictDoNothing();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "matter.assign",
      resourceType: "matter",
      resourceId: input.matterId,
      metadata: { userId: input.userId, roleOnMatter: input.roleOnMatter },
    });

    return { ok: true };
  });
}

// --- SPEC-002 §7.4: Party update ---

export function parsePartyUpdate(input: unknown): PartyUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: PartyUpdateRequest = { id: requiredString(body.id, "id") };

  const role = cleanString(body.role);
  if (role) {
    if (!PARTY_ROLES.has(role as PartyRole)) throw validation("role is invalid", ["role"]);
    result.role = role as PartyRole;
  }

  const displayName = cleanString(body.displayName);
  if (displayName) result.displayName = displayName;

  if (body.isClient !== undefined) result.isClient = Boolean(body.isClient);

  if (body.clientId !== undefined) {
    result.clientId = body.clientId === null ? null : (cleanString(body.clientId) ?? null);
  }

  if (body.contact !== undefined) {
    result.contact = body.contact === null ? null : (cleanString(body.contact) ?? null);
  }

  return result;
}

export async function updateParty(
  actor: ActorContext,
  partyId: string,
  input: PartyUpdateRequest,
): Promise<PartyUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const { id: _id, ...patch } = input;
    const [row] = await tx
      .update(schema.party)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(schema.party.id, partyId), isNull(schema.party.deletedAt)))
      .returning({ updatedAt: schema.party.updatedAt });

    if (!row) throw notFound("party");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "party.update",
      resourceType: "party",
      resourceId: partyId,
      metadata: patch as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

// --- SPEC-002 §7.5: Court file update ---

export function parseCourtFileUpdate(input: unknown): CourtFileUpdateRequest {
  const body = input as Record<string, unknown>;
  const result: CourtFileUpdateRequest = { id: requiredString(body.id, "id") };

  if (body.esasNo !== undefined) {
    result.esasNo = body.esasNo === null ? null : (cleanString(body.esasNo) ?? null);
  }
  if (body.kararNo !== undefined) {
    result.kararNo = body.kararNo === null ? null : (cleanString(body.kararNo) ?? null);
  }
  if (body.courtName !== undefined) {
    result.courtName = body.courtName === null ? null : (cleanString(body.courtName) ?? null);
  }
  if (body.courtUnit !== undefined) {
    result.courtUnit = body.courtUnit === null ? null : (cleanString(body.courtUnit) ?? null);
  }
  if (body.branch !== undefined) {
    const branch = cleanString(body.branch);
    if (branch && !JUDICIAL_BRANCHES.has(branch as JudicialBranch)) {
      throw validation("branch is invalid", ["branch"]);
    }
    result.branch = body.branch === null ? null : ((branch as JudicialBranch | undefined) ?? null);
  }
  if (body.uyapFileRef !== undefined) {
    result.uyapFileRef = body.uyapFileRef === null ? null : (cleanString(body.uyapFileRef) ?? null);
  }
  if (body.openedOn !== undefined) {
    result.openedOn =
      body.openedOn === null ? null : (optionalDate(body.openedOn, "openedOn") ?? null);
  }
  if (body.status !== undefined) {
    result.status = body.status === null ? null : (cleanString(body.status) ?? null);
  }

  return result;
}

export async function updateCourtFile(
  actor: ActorContext,
  courtFileId: string,
  input: CourtFileUpdateRequest,
): Promise<CourtFileUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const { id: _id, ...patch } = input;
    const [row] = await tx
      .update(schema.courtFile)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(schema.courtFile.id, courtFileId), isNull(schema.courtFile.deletedAt)))
      .returning({ updatedAt: schema.courtFile.updatedAt });

    if (!row) throw notFound("courtFile");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "courtFile.update",
      resourceType: "courtFile",
      resourceId: courtFileId,
      metadata: patch as Record<string, unknown>,
    });

    return { updatedAt: row.updatedAt.toISOString() };
  });
}

// --- SPEC-002 §7.6: Interim decision ---

export function parseInterimDecisionAdd(input: unknown): InterimDecisionAddRequest {
  const body = input as Record<string, unknown>;
  return {
    matterId: requiredString(body.matterId, "matterId"),
    hearingId: cleanString(body.hearingId),
    decidedOn: requiredIsoDateTime(body.decidedOn, "decidedOn"),
    text: requiredString(body.text, "text"),
    actionRequired: body.actionRequired === true ? true : undefined,
  };
}

export async function addInterimDecision(
  actor: ActorContext,
  input: InterimDecisionAddRequest,
): Promise<InterimDecisionAddResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    await ensureMatterExists(tx, input.matterId);

    const [row] = await tx
      .insert(schema.interimDecision)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        hearingId: input.hearingId,
        decidedOn: input.decidedOn ?? undefined,
        text: input.text,
        actionRequired: input.actionRequired ?? false,
      })
      .returning({ id: schema.interimDecision.id, createdAt: schema.interimDecision.createdAt });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "interimDecision.add",
      resourceType: "interimDecision",
      resourceId: row.id,
      metadata: { matterId: input.matterId, decidedOn: input.decidedOn },
    });

    return { id: row.id, createdAt: row.createdAt.toISOString() };
  });
}

// --- SPEC-002 §7.7: Deadline confirm/complete ---

export async function confirmDeadline(
  actor: ActorContext,
  deadlineId: string,
): Promise<DeadlineConfirmResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.deadline)
      .set({ confirmation: "confirmed", updatedAt: new Date() })
      .where(and(eq(schema.deadline.id, deadlineId), isNull(schema.deadline.deletedAt)))
      .returning({ id: schema.deadline.id });

    if (!row) throw notFound("deadline");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.confirm",
      resourceType: "deadline",
      resourceId: deadlineId,
    });

    return { id: row.id, confirmation: "confirmed" };
  });
}

export async function completeDeadline(
  actor: ActorContext,
  deadlineId: string,
): Promise<DeadlineCompleteResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const now = new Date();
    const [row] = await tx
      .update(schema.deadline)
      .set({ completedAt: now, updatedAt: now })
      .where(and(eq(schema.deadline.id, deadlineId), isNull(schema.deadline.deletedAt)))
      .returning({ id: schema.deadline.id });

    if (!row) throw notFound("deadline");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.complete",
      resourceType: "deadline",
      resourceId: deadlineId,
    });

    return { id: row.id, completedAt: now.toISOString() };
  });
}
