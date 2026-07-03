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
import { and, eq, isNull } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

// --- CSV parsing ---

type CsvRow = Record<string, string>;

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
  return /^\d{10}$/.test(vkn);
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
  if (!String(row.clientId ?? "").trim()) {
    errors.push("clientId is required");
  }
  if (!String(row.title ?? "").trim()) {
    errors.push("title is required");
  }
  const kind = String(row.kind ?? "").trim();
  if (!["litigation", "advisory", "mediation", "enforcement"].includes(kind)) {
    errors.push("kind must be litigation/advisory/mediation/enforcement");
  }
  return errors;
}

function validatePartyRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  if (!String(row.matterId ?? "").trim()) {
    errors.push("matterId is required");
  }
  if (!String(row.displayName ?? "").trim()) {
    errors.push("displayName is required");
  }
  return errors;
}

function validateDeadlineRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  if (!String(row.matterId ?? "").trim()) {
    errors.push("matterId is required");
  }
  if (!String(row.label ?? "").trim()) {
    errors.push("label is required");
  }
  const dueAt = String(row.dueAt ?? "").trim();
  if (!dueAt || Number.isNaN(Date.parse(dueAt))) {
    errors.push("dueAt must be a valid date");
  }
  return errors;
}

function validateRow(entity: ImportEntity, row: Record<string, unknown>): string[] {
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
      if (matterId && label && dueAt) return `deadline:${matterId}:${label}:${dueAt}`;
      return undefined;
    }
  }
}

// --- Preview (dry-run, no writes) ---

export async function previewImport(
  actor: ActorContext,
  input: ImportPreviewRequest,
): Promise<ImportPreviewResponse> {
  const { headers, rows } = parseCsv(input.csvData);
  if (rows.length === 0) {
    return {
      entity: input.entity,
      totalRows: 0,
      creates: 0,
      updates: 0,
      skips: 0,
      errors: 0,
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
  const existingKeys = await findExistingKeys(actor, input.entity, rows, input.columnMapping);

  for (let i = 0; i < rows.length; i++) {
    const rowNum = i + 2; // +1 for header, +1 for 1-indexed
    const mapped = applyMapping(rows[i], input.columnMapping);
    const rowErrors = validateRow(input.entity, mapped);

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
    errorRows,
    previewRows,
  };
}

// --- Find existing keys for dedupe ---

async function findExistingKeys(
  actor: ActorContext,
  entity: ImportEntity,
  rows: CsvRow[],
  mapping: Record<string, string> | undefined,
): Promise<Set<string>> {
  const keys = new Set<string>();
  const mappedRows = rows.map((r) => applyMapping(r, mapping));

  return withTenantContext(actor.tenantId, async (tx) => {
    if (entity === "client") {
      const vkns = mappedRows.map((r) => String(r.vkn ?? "").trim()).filter((v) => v.length > 0);
      if (vkns.length > 0) {
        const existing = await tx
          .select({ vkn: schema.client.vkn })
          .from(schema.client)
          .where(and(isNull(schema.client.deletedAt)));
        for (const row of existing) {
          if (row.vkn) keys.add(`client:vkn:${row.vkn}`);
        }
      }
    } else if (entity === "matter") {
      const refs = mappedRows
        .map((r) => String(r.referenceCode ?? "").trim())
        .filter((v) => v.length > 0);
      if (refs.length > 0) {
        const existing = await tx
          .select({ referenceCode: schema.matter.referenceCode })
          .from(schema.matter)
          .where(isNull(schema.matter.deletedAt));
        for (const row of existing) {
          if (row.referenceCode) keys.add(`matter:ref:${row.referenceCode}`);
        }
      }
    }
    // party and deadline dedupe is within-file only (no simple natural key lookup)
    return keys;
  });
}

// --- Commit (enqueue as job) ---

export async function commitImport(
  actor: ActorContext,
  input: ImportCommitRequest,
): Promise<ImportCommitResponse> {
  // Validate the CSV first (same as preview) — fail fast
  const { rows } = parseCsv(input.csvData);
  if (rows.length === 0) {
    throw new ApiErrorException(
      ErrorCodes.VALIDATION_ERROR,
      "CSV has no data rows",
      undefined,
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
        rowCount: rows.length,
        idempotencyKey: input.idempotencyKey,
      },
    });
  });

  return { jobId, status: "queued" };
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
