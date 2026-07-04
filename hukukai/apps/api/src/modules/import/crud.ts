import { createHash } from "node:crypto";
import type {
  ImportCommitRequest,
  ImportCommitResponse,
  ImportEntity,
  ImportPreviewRequest,
  ImportPreviewResponse,
  ImportProfileListResponse,
  ImportProfileSaveRequest,
  ImportProfileSaveResponse,
  ImportRowResult,
} from "@hukukai/contracts";
import type { DeadlineSource, MatterKind, PartyRole } from "@hukukai/domain";
import { and, eq, isNull } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

// --- CSV parsing ---

type CsvRow = Record<string, string>;

const MATTER_KINDS = new Set<MatterKind>(["litigation", "advisory", "mediation", "enforcement"]);
const PARTY_ROLES = new Set<PartyRole>([
  "davaci",
  "davali",
  "vekil",
  "muvekkil",
  "ucuncu_kisi",
  "tanik",
  "bilirkisi",
]);
const DEADLINE_SOURCES = new Set<DeadlineSource>(["manual", "uyap", "uets", "ai_suggested"]);

type ImportKeyMap = Map<string, string>;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseCsv(csvData: string): { headers: string[]; rows: CsvRow[] } {
  const lines = csvData.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = splitCsvLine(lines[0]);
  const rows: CsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCsvLine(lines[i]);
    const row: CsvRow = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] ?? "";
    }
    rows.push(row);
  }

  return { headers, rows };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

// --- Column mapping ---

function applyMapping(
  row: CsvRow,
  mapping: Record<string, string> | undefined,
): Record<string, unknown> {
  if (!mapping) return { ...row };
  const mapped: Record<string, unknown> = {};
  for (const [csvColumn, fieldName] of Object.entries(mapping)) {
    mapped[fieldName] = row[csvColumn] ?? "";
  }
  return mapped;
}

function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isUuid(value: unknown): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

function validateRequiredUuid(row: Record<string, unknown>, field: string, errors: string[]): void {
  const value = String(row[field] ?? "").trim();
  if (!value) {
    errors.push(`${field} is required`);
  } else if (!isUuid(value)) {
    errors.push(`${field} must be a valid UUID`);
  }
}

function validateOptionalUuid(row: Record<string, unknown>, field: string, errors: string[]): void {
  const value = String(row[field] ?? "").trim();
  if (value && !isUuid(value)) {
    errors.push(`${field} must be a valid UUID`);
  }
}

function normalizeMapping(mapping: Record<string, string> | undefined): Record<string, string> {
  return Object.fromEntries(Object.entries(mapping ?? {}).sort(([a], [b]) => a.localeCompare(b)));
}

function previewToken(actor: ActorContext, input: ImportPreviewRequest): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        tenantId: actor.tenantId,
        entity: input.entity,
        csvData: input.csvData,
        columnMapping: normalizeMapping(input.columnMapping),
      }),
    )
    .digest("hex");
}

// --- Validation ---

export function validateTckn(tckn: string): boolean {
  if (!/^\d{11}$/.test(tckn)) return false;
  const digits = tckn.split("").map(Number);
  const sum10 = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const sum11 = digits[1] + digits[3] + digits[5] + digits[7];
  const c10 = (sum10 * 7 - sum11) % 10;
  const c11 = (sum10 + sum11 + digits[9]) % 10;
  return digits[9] === c10 && digits[10] === c11;
}

export function validateVkn(vkn: string): boolean {
  if (!/^\d{10}$/.test(vkn)) return false;
  const digits = vkn.split("").map(Number);
  let sum = 0;

  for (let i = 0; i < 9; i++) {
    const adjusted = (digits[i] + 9 - i) % 10;
    let weighted = (adjusted * 2 ** (9 - i)) % 9;
    if (adjusted !== 0 && weighted === 0) weighted = 9;
    sum += weighted;
  }

  return digits[9] === (10 - (sum % 10)) % 10;
}

export function validateClientRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const kind = String(row.kind ?? "").trim();
  if (kind !== "person" && kind !== "organization") {
    errors.push("kind must be 'person' or 'organization'");
  }
  const displayName = String(row.displayName ?? "").trim();
  if (!displayName) {
    errors.push("displayName is required");
  }
  const vkn = String(row.vkn ?? "").trim();
  if (vkn) {
    if (kind === "person" && !validateTckn(vkn)) {
      errors.push("TCKN is invalid");
    } else if (kind === "organization" && !validateVkn(vkn)) {
      errors.push("VKN is invalid");
    }
  }
  return errors;
}

export function validateMatterRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "clientId", errors);
  validateOptionalUuid(row, "ownerUserId", errors);
  if (!String(row.title ?? "").trim()) {
    errors.push("title is required");
  }
  const kind = String(row.kind ?? "").trim();
  if (!MATTER_KINDS.has(kind as MatterKind)) {
    errors.push("kind must be litigation/advisory/mediation/enforcement");
  }
  return errors;
}

function validatePartyRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "matterId", errors);
  validateOptionalUuid(row, "clientId", errors);
  if (!String(row.displayName ?? "").trim()) {
    errors.push("displayName is required");
  }
  const role = String(row.role ?? "").trim();
  if (!PARTY_ROLES.has(role as PartyRole)) {
    errors.push("role is invalid");
  }
  return errors;
}

function validateDeadlineRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "matterId", errors);
  if (!String(row.label ?? "").trim()) {
    errors.push("label is required");
  }
  const dueAt = String(row.dueAt ?? "").trim();
  if (!dueAt || Number.isNaN(Date.parse(dueAt))) {
    errors.push("dueAt must be a valid date");
  }
  const source = String(row.source ?? "manual").trim();
  if (!DEADLINE_SOURCES.has(source as DeadlineSource)) {
    errors.push("source is invalid");
  }
  return errors;
}

export function validateImportRow(entity: ImportEntity, row: Record<string, unknown>): string[] {
  switch (entity) {
    case "client":
      return validateClientRow(row);
    case "matter":
      return validateMatterRow(row);
    case "party":
      return validatePartyRow(row);
    case "deadline":
      return validateDeadlineRow(row);
  }
}

// --- Dedupe ---

export function dedupeKey(entity: ImportEntity, row: Record<string, unknown>): string | undefined {
  switch (entity) {
    case "client": {
      const vkn = String(row.vkn ?? "").trim();
      const name = String(row.displayName ?? "")
        .trim()
        .toLowerCase();
      if (vkn) return `client:vkn:${vkn}`;
      if (name) return `client:name:${name}`;
      return undefined;
    }
    case "matter": {
      const ref = String(row.referenceCode ?? "").trim();
      if (ref) return `matter:ref:${ref}`;
      return undefined;
    }
    case "party": {
      const matterId = String(row.matterId ?? "").trim();
      const name = String(row.displayName ?? "")
        .trim()
        .toLowerCase();
      const role = String(row.role ?? "")
        .trim()
        .toLowerCase();
      if (matterId && name && role) return `party:${matterId}:${name}:${role}`;
      return undefined;
    }
    case "deadline": {
      const matterId = String(row.matterId ?? "").trim();
      const label = String(row.label ?? "")
        .trim()
        .toLowerCase();
      const dueAt = String(row.dueAt ?? "").trim();
      const parsedDueAt = Date.parse(dueAt);
      if (matterId && label && !Number.isNaN(parsedDueAt)) {
        return `deadline:${matterId}:${label}:${new Date(parsedDueAt).toISOString()}`;
      }
      return undefined;
    }
  }
}

// --- Preview (dry-run, no writes) ---

export async function previewImport(
  actor: ActorContext,
  input: ImportPreviewRequest,
): Promise<ImportPreviewResponse> {
  const { rows } = parseCsv(input.csvData);
  const token = previewToken(actor, input);
  if (rows.length === 0) {
    return {
      entity: input.entity,
      totalRows: 0,
      creates: 0,
      updates: 0,
      skips: 0,
      errors: 0,
      previewToken: token,
      errorRows: [],
      previewRows: [],
    };
  }

  const results: ImportRowResult[] = [];
  const seenKeys = new Set<string>();
  let creates = 0;
  let updates = 0;
  let skips = 0;
  let errors = 0;

  // Check existing records for dedupe
  const existingKeys = await findExistingKeyMap(actor, input.entity, rows, input.columnMapping);

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 2; // +1 for header, +1 for 1-indexed
    const mapped = applyMapping(rows[i], input.columnMapping);
    const rowErrors = validateImportRow(input.entity, mapped);

    if (rowErrors.length > 0) {
      errors++;
      results.push({
        row: rowNum,
        status: "error",
        reason: rowErrors.join("; "),
      });
      continue;
    }

    const key = dedupeKey(input.entity, mapped);
    if (key && seenKeys.has(key)) {
      skips++;
      results.push({ row: rowNum, status: "skip", reason: "duplicate within file" });
      continue;
    }
    if (key) seenKeys.add(key);

    if (key && existingKeys.has(key)) {
      updates++;
      results.push({ row: rowNum, status: "update", reason: "matches existing record" });
    } else {
      creates++;
      results.push({ row: rowNum, status: "create" });
    }
  }

  // Limit preview rows to first 100 for response size
  const previewRows = results.slice(0, 100);
  const errorRows = results.filter((r) => r.status === "error");

  return {
    entity: input.entity,
    totalRows: rows.length,
    creates,
    updates,
    skips,
    errors,
    previewToken: token,
    errorRows,
    previewRows,
  };
}

// --- Find existing keys for dedupe ---

async function findExistingKeyMap(
  actor: ActorContext,
  entity: ImportEntity,
  rows: CsvRow[],
  mapping: Record<string, string> | undefined,
): Promise<ImportKeyMap> {
  return withTenantContext(actor.tenantId, async (tx) =>
    collectExistingKeyMap(tx, entity, rows, mapping),
  );
}

async function collectExistingKeyMap(
  tx: Tx,
  entity: ImportEntity,
  rows: CsvRow[],
  mapping: Record<string, string> | undefined,
): Promise<ImportKeyMap> {
  const keys: ImportKeyMap = new Map();
  const mappedRows = rows.map((r) => applyMapping(r, mapping));

  if (entity === "client") {
    const hasDedupeKey = mappedRows.some((r) => dedupeKey("client", r));
    if (hasDedupeKey) {
      const existing = await tx
        .select({
          id: schema.client.id,
          vkn: schema.client.vkn,
          displayName: schema.client.displayName,
        })
        .from(schema.client)
        .where(and(isNull(schema.client.deletedAt)));
      for (const row of existing) {
        if (row.vkn) keys.set(`client:vkn:${row.vkn}`, row.id);
        const name = row.displayName.trim().toLowerCase();
        if (name) keys.set(`client:name:${name}`, row.id);
      }
    }
  } else if (entity === "matter") {
    const hasDedupeKey = mappedRows.some((r) => dedupeKey("matter", r));
    if (hasDedupeKey) {
      const existing = await tx
        .select({ id: schema.matter.id, referenceCode: schema.matter.referenceCode })
        .from(schema.matter)
        .where(isNull(schema.matter.deletedAt));
      for (const row of existing) {
        if (row.referenceCode) keys.set(`matter:ref:${row.referenceCode}`, row.id);
      }
    }
  } else if (entity === "party") {
    const hasDedupeKey = mappedRows.some((r) => dedupeKey("party", r));
    if (hasDedupeKey) {
      const existing = await tx
        .select({
          id: schema.party.id,
          matterId: schema.party.matterId,
          displayName: schema.party.displayName,
          role: schema.party.role,
        })
        .from(schema.party)
        .where(isNull(schema.party.deletedAt));
      for (const row of existing) {
        const key = dedupeKey("party", {
          matterId: row.matterId,
          displayName: row.displayName,
          role: row.role,
        });
        if (key) keys.set(key, row.id);
      }
    }
  } else if (entity === "deadline") {
    const hasDedupeKey = mappedRows.some((r) => dedupeKey("deadline", r));
    if (hasDedupeKey) {
      const existing = await tx
        .select({
          id: schema.deadline.id,
          matterId: schema.deadline.matterId,
          label: schema.deadline.label,
          dueAt: schema.deadline.dueAt,
        })
        .from(schema.deadline)
        .where(isNull(schema.deadline.deletedAt));
      for (const row of existing) {
        const key = dedupeKey("deadline", {
          matterId: row.matterId,
          label: row.label,
          dueAt: row.dueAt.toISOString(),
        });
        if (key) keys.set(key, row.id);
      }
    }
  }

  return keys;
}

// --- Commit (enqueue as job) ---

export async function commitImport(
  actor: ActorContext,
  input: ImportCommitRequest,
): Promise<ImportCommitResponse> {
  const preview = await previewImport(actor, input);
  if (preview.totalRows === 0) {
    throw new ApiErrorException(
      ErrorCodes.VALIDATION_ERROR,
      "CSV has no data rows",
      undefined,
      422,
    );
  }
  if (preview.previewToken !== input.previewToken) {
    throw new ApiErrorException(
      ErrorCodes.VALIDATION_ERROR,
      "previewToken does not match this import payload",
      undefined,
      422,
    );
  }
  if (preview.errors > 0) {
    throw new ApiErrorException(
      ErrorCodes.VALIDATION_ERROR,
      "CSV has validation errors; run preview and fix invalid rows before commit",
      { errorRows: preview.errorRows },
      422,
    );
  }

  // Enqueue as a job with idempotency key
  const jobId = await enqueue({
    kind: "export", // reuse existing job kind for import processing
    payload: {
      type: "import",
      entity: input.entity,
      csvData: input.csvData,
      columnMapping: input.columnMapping ?? {},
      previewToken: input.previewToken,
      idempotencyKey: input.idempotencyKey,
      tenantId: actor.tenantId,
      userId: actor.userId,
    },
    tenantId: actor.tenantId,
    createdByUserId: actor.userId,
    idempotencyKey: input.idempotencyKey,
    requiresUserConfirmation: false,
  });

  // Audit the import commit
  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.commit",
      resourceType: "job",
      resourceId: jobId,
      metadata: {
        entity: input.entity,
        rowCount: preview.totalRows,
        creates: preview.creates,
        updates: preview.updates,
        skips: preview.skips,
        idempotencyKey: input.idempotencyKey,
      },
    });
  });

  return { jobId, status: "queued" };
}

export async function processImportJob(
  actor: ActorContext,
  jobId: string,
  input: ImportCommitRequest,
): Promise<void> {
  const preview = await previewImport(actor, input);
  if (
    preview.previewToken !== input.previewToken ||
    preview.errors > 0 ||
    preview.totalRows === 0
  ) {
    throw new Error("Import job payload no longer matches an approved valid preview");
  }

  const { rows } = parseCsv(input.csvData);
  const seenKeys = new Set<string>();
  let created = 0;
  let updated = 0;
  let skipped = 0;

  await withTenantContext(actor.tenantId, async (tx) => {
    const existingKeys = await collectExistingKeyMap(tx, input.entity, rows, input.columnMapping);

    for (let i = 0; i < rows.length; i++) {
      const mapped = applyMapping(rows[i], input.columnMapping);
      const key = dedupeKey(input.entity, mapped);

      if (key && seenKeys.has(key)) {
        skipped++;
        continue;
      }
      if (key) seenKeys.add(key);

      const existingId = key ? existingKeys.get(key) : undefined;
      if (existingId) {
        await updateImportedRow(tx, actor, input.entity, existingId, mapped, jobId);
        updated++;
      } else {
        const createdId = await createImportedRow(tx, actor, input.entity, mapped, jobId);
        if (key) existingKeys.set(key, createdId);
        created++;
      }
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.complete",
      resourceType: "job",
      resourceId: jobId,
      metadata: {
        entity: input.entity,
        created,
        updated,
        skipped,
        totalRows: rows.length,
      },
    });
  });
}

function deadlineConfirmationForSource(source: DeadlineSource): "confirmed" | "needs_review" {
  return source === "manual" ? "confirmed" : "needs_review";
}

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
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

async function createImportedRow(
  tx: Tx,
  actor: ActorContext,
  entity: ImportEntity,
  row: Record<string, unknown>,
  jobId: string,
): Promise<string> {
  if (entity === "client") {
    const [created] = await tx
      .insert(schema.client)
      .values({
        tenantId: actor.tenantId,
        kind: String(row.kind).trim() as "person" | "organization",
        displayName: String(row.displayName).trim(),
        vkn: cleanString(row.vkn),
        email: cleanString(row.email),
        phone: cleanString(row.phone),
        address: cleanString(row.address),
        notes: cleanString(row.notes),
      })
      .returning({ id: schema.client.id });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.client.create",
      resourceType: "client",
      resourceId: created.id,
      metadata: { jobId },
    });
    return created.id;
  }

  if (entity === "matter") {
    const ownerUserId = cleanString(row.ownerUserId);
    await ensureClientExists(tx, String(row.clientId).trim());
    if (ownerUserId) {
      await ensureUserExists(tx, ownerUserId);
    }

    const [created] = await tx
      .insert(schema.matter)
      .values({
        tenantId: actor.tenantId,
        clientId: String(row.clientId).trim(),
        title: String(row.title).trim(),
        kind: String(row.kind).trim() as MatterKind,
        referenceCode: cleanString(row.referenceCode),
        ownerUserId,
        openedOn: cleanString(row.openedOn),
      })
      .returning({ id: schema.matter.id });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.matter.create",
      resourceType: "matter",
      resourceId: created.id,
      metadata: { jobId },
    });
    return created.id;
  }

  if (entity === "party") {
    const clientId = cleanString(row.clientId);
    await ensureMatterExists(tx, String(row.matterId).trim());
    if (clientId) {
      await ensureClientExists(tx, clientId);
    }

    const [created] = await tx
      .insert(schema.party)
      .values({
        tenantId: actor.tenantId,
        matterId: String(row.matterId).trim(),
        role: String(row.role).trim() as PartyRole,
        displayName: String(row.displayName).trim(),
        isClient: String(row.isClient ?? "").trim() === "true" || row.isClient === true,
        clientId,
        vkn: cleanString(row.vkn),
        contact: cleanString(row.contact),
      })
      .returning({ id: schema.party.id });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.party.create",
      resourceType: "party",
      resourceId: created.id,
      metadata: { jobId },
    });
    return created.id;
  }

  const source = (cleanString(row.source) ?? "manual") as DeadlineSource;
  await ensureMatterExists(tx, String(row.matterId).trim());

  const [created] = await tx
    .insert(schema.deadline)
    .values({
      tenantId: actor.tenantId,
      matterId: String(row.matterId).trim(),
      label: String(row.label).trim(),
      dueAt: new Date(String(row.dueAt).trim()),
      basis: cleanString(row.basis),
      source,
      confirmation: deadlineConfirmationForSource(source),
      createdByUserId: actor.userId,
      createdByJobId: jobId,
    })
    .returning({ id: schema.deadline.id });

  await writeAuditEvent(tx, {
    actorUserId: actor.userId,
    action: "import.deadline.create",
    resourceType: "deadline",
    resourceId: created.id,
    metadata: { jobId, source },
  });
  return created.id;
}

async function updateImportedRow(
  tx: Tx,
  actor: ActorContext,
  entity: ImportEntity,
  id: string,
  row: Record<string, unknown>,
  jobId: string,
): Promise<void> {
  if (entity === "client") {
    await tx
      .update(schema.client)
      .set({
        kind: String(row.kind).trim() as "person" | "organization",
        displayName: String(row.displayName).trim(),
        vkn: cleanString(row.vkn),
        email: cleanString(row.email),
        phone: cleanString(row.phone),
        address: cleanString(row.address),
        notes: cleanString(row.notes),
        updatedAt: new Date(),
      })
      .where(eq(schema.client.id, id));
  } else if (entity === "matter") {
    const ownerUserId = cleanString(row.ownerUserId);
    await ensureClientExists(tx, String(row.clientId).trim());
    if (ownerUserId) {
      await ensureUserExists(tx, ownerUserId);
    }

    await tx
      .update(schema.matter)
      .set({
        clientId: String(row.clientId).trim(),
        title: String(row.title).trim(),
        kind: String(row.kind).trim() as MatterKind,
        referenceCode: cleanString(row.referenceCode),
        ownerUserId,
        openedOn: cleanString(row.openedOn),
        updatedAt: new Date(),
      })
      .where(eq(schema.matter.id, id));
  } else if (entity === "party") {
    const clientId = cleanString(row.clientId);
    await ensureMatterExists(tx, String(row.matterId).trim());
    if (clientId) {
      await ensureClientExists(tx, clientId);
    }

    await tx
      .update(schema.party)
      .set({
        matterId: String(row.matterId).trim(),
        role: String(row.role).trim() as PartyRole,
        displayName: String(row.displayName).trim(),
        isClient: String(row.isClient ?? "").trim() === "true" || row.isClient === true,
        clientId,
        vkn: cleanString(row.vkn),
        contact: cleanString(row.contact),
        updatedAt: new Date(),
      })
      .where(eq(schema.party.id, id));
  } else {
    const source = (cleanString(row.source) ?? "manual") as DeadlineSource;
    await ensureMatterExists(tx, String(row.matterId).trim());

    await tx
      .update(schema.deadline)
      .set({
        matterId: String(row.matterId).trim(),
        label: String(row.label).trim(),
        dueAt: new Date(String(row.dueAt).trim()),
        basis: cleanString(row.basis),
        source,
        confirmation: deadlineConfirmationForSource(source),
        createdByJobId: jobId,
        updatedAt: new Date(),
      })
      .where(eq(schema.deadline.id, id));
  }

  await writeAuditEvent(tx, {
    actorUserId: actor.userId,
    action: `import.${entity}.update`,
    resourceType: entity,
    resourceId: id,
    metadata: { jobId },
  });
}

// --- Import profiles (saved column mappings) ---

export async function saveImportProfile(
  actor: ActorContext,
  input: ImportProfileSaveRequest,
): Promise<ImportProfileSaveResponse> {
  // Store as a JSON blob in a note-like fashion — for MVP we use a simple approach
  // In production this would be a dedicated table, but for now we store in audit metadata
  // and return a synthetic ID
  const profileId = crypto.randomUUID();

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "import.profile.save",
      resourceType: "import_profile",
      resourceId: profileId,
      metadata: { name: input.name, entity: input.entity, columnMapping: input.columnMapping },
    });
  });

  return { id: profileId };
}

export async function listImportProfiles(
  actor: ActorContext,
  entity?: ImportEntity,
): Promise<ImportProfileListResponse> {
  // For MVP, profiles are stored as audit events — query them back
  return withTenantContext(actor.tenantId, async (tx) => {
    const rows = await tx
      .select()
      .from(schema.auditEvent)
      .where(
        and(
          eq(schema.auditEvent.action, "import.profile.save"),
          entity ? undefined : undefined, // no filtering by entity in audit_event
        ),
      )
      .orderBy(schema.auditEvent.occurredAt);

    const items = rows
      .filter((row) => {
        if (!entity) return true;
        const meta = row.metadata as Record<string, unknown> | null;
        return meta?.entity === entity;
      })
      .map((row) => {
        const meta = row.metadata as Record<string, unknown>;
        return {
          id: row.id,
          name: String(meta.name ?? ""),
          entity: meta.entity as ImportEntity,
          columnMapping: meta.columnMapping as Record<string, string>,
        };
      });

    return { items };
  });
}
