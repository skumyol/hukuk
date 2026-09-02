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
import {
  applyMapping,
  type CsvRow,
  cleanString,
  dedupeKey,
  type ImportKeyMap,
  normalizeMapping,
  parseCsv,
  validateImportRow,
} from "./parser";

export {
  dedupeKey,
  parseCsv,
  validateClientRow,
  validateImportRow,
  validateMatterRow,
  validateTckn,
  validateVkn,
} from "./parser";

type ActorContext = {
  tenantId: string;
  userId: string;
};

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
