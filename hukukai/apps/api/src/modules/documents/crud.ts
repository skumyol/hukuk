import { createHash } from "node:crypto";
import type {
  BatchDocumentCommitFileResult,
  BatchDocumentCommitRequest,
  BatchDocumentCommitResponse,
  BatchDocumentImportFileResult,
  BatchDocumentImportRequest,
  BatchDocumentImportResponse,
  CitationListRequest,
  CitationListResponse,
  CitationSpanItem,
  DocumentApplyCorrectionRequest,
  DocumentApplyCorrectionResponse,
  DocumentCommitUploadRequest,
  DocumentCommitUploadResponse,
  DocumentGetResponse,
  DocumentItem,
  DocumentListRequest,
  DocumentListResponse,
  DocumentPresignDownloadResponse,
  DocumentReprocessRequest,
  DocumentReprocessResponse,
  DocumentRequestUploadRequest,
  DocumentRequestUploadResponse,
} from "@hukukai/contracts";
import { and, desc, eq, isNull, lt, ne } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import { getStorage, makeStorageKey } from "./storage";

type ActorContext = {
  tenantId: string;
  userId: string;
};

const MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

const ALLOWED_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
  "text/plain",
  "application/vnd.ufp",
  "application/x-udf",
  "audio/wav",
  "audio/x-wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/webm",
  "audio/flac",
]);

const MAX_BYTE_SIZE = 100 * 1024 * 1024; // 100 MB

function validation(message: string, fields?: string[]): ApiErrorException {
  return new ApiErrorException(ErrorCodes.VALIDATION_ERROR, message, { fields }, 422);
}

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

type DocumentRow = typeof schema.document.$inferSelect;

async function nextDocumentVersion(tx: Tx, documentId: string): Promise<number> {
  const versions = await tx
    .select({ version: schema.documentVersion.version })
    .from(schema.documentVersion)
    .where(eq(schema.documentVersion.documentId, documentId))
    .orderBy(desc(schema.documentVersion.version))
    .limit(1);
  return (versions[0]?.version ?? 0) + 1;
}

function toDocumentItem(row: DocumentRow): DocumentItem {
  return {
    id: row.id,
    tenantId: row.tenantId,
    matterId: row.matterId,
    sourceKind: row.sourceKind,
    originalFilename: row.originalFilename,
    mimeType: row.mimeType ?? undefined,
    byteSize: row.byteSize ?? undefined,
    status: row.status,
    pageCount: row.pageCount ?? undefined,
    ocrConfidence: row.ocrConfidence ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// --- SPEC-005 §3: requestUpload — presigned PUT ---

export async function requestUpload(
  actor: ActorContext,
  input: DocumentRequestUploadRequest,
): Promise<DocumentRequestUploadResponse> {
  if (!ALLOWED_MIMES.has(input.mime)) {
    throw validation(`mime type '${input.mime}' is not allowed`, ["mime"]);
  }
  if (input.byteSize > MAX_BYTE_SIZE) {
    throw validation(`file size exceeds ${MAX_BYTE_SIZE} bytes`, ["byteSize"]);
  }

  const documentId = crypto.randomUUID();
  const storageKey = makeStorageKey(actor.tenantId, documentId, input.filename);
  const storage = getStorage();
  const uploadUrl = await storage.presignUpload(storageKey);

  // Create the document row with status='uploaded' (pre-upload)
  await withTenantContext(actor.tenantId, async (tx) => {
    await tx.insert(schema.document).values({
      id: documentId,
      tenantId: actor.tenantId,
      matterId: input.matterId,
      sourceKind: "upload",
      originalFilename: input.filename,
      mimeType: input.mime,
      byteSize: input.byteSize,
      storageKey,
      status: "uploaded",
      uploadedByUserId: actor.userId,
    });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.requestUpload",
      resourceType: "document",
      resourceId: documentId,
      metadata: { filename: input.filename, mime: input.mime, byteSize: input.byteSize },
    });
  });

  return { documentId, uploadUrl, storageKey };
}

// --- SPEC-005 §3: commitUpload — verify sha256, dedup, enqueue job ---

export async function commitUpload(
  actor: ActorContext,
  input: DocumentCommitUploadRequest,
): Promise<DocumentCommitUploadResponse> {
  const storage = getStorage();

  return withTenantContext(actor.tenantId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, input.documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!doc) {
      throw notFound("document");
    }
    if (!doc.storageKey.startsWith(`${actor.tenantId}/`)) {
      throw new ApiErrorException(
        ErrorCodes.FORBIDDEN,
        "document storage key is outside tenant scope",
        undefined,
        403,
      );
    }
    if (!(await storage.exists(doc.storageKey))) {
      throw validation("uploaded object does not exist", ["documentId"]);
    }

    const actualSha256 = await storage.sha256(doc.storageKey);
    if (actualSha256 !== input.sha256) {
      throw validation("sha256 does not match uploaded object", ["sha256"]);
    }

    // Check for dedup: (tenant_id, content_sha256) unique
    if (input.sha256) {
      const [existing] = await tx
        .select({ id: schema.document.id, processingJobId: schema.document.processingJobId })
        .from(schema.document)
        .where(
          and(
            eq(schema.document.tenantId, actor.tenantId),
            eq(schema.document.contentSha256, input.sha256),
            isNull(schema.document.deletedAt),
            ne(schema.document.id, input.documentId),
          ),
        )
        .limit(1);

      if (existing) {
        // Dedup: keep the unique tenant+sha invariant on the existing document and quarantine
        // the duplicate upload row for audit/traceability.
        await tx
          .update(schema.document)
          .set({ status: "quarantined" })
          .where(eq(schema.document.id, input.documentId));

        await writeAuditEvent(tx, {
          actorUserId: actor.userId,
          action: "document.dedup",
          resourceType: "document",
          resourceId: input.documentId,
          metadata: { sha256: input.sha256, existingDocumentId: existing.id },
        });

        return {
          documentId: existing.id,
          status: "ready" as const,
          jobId: existing.processingJobId ?? "",
          deduplicated: true,
        };
      }
    }

    // Update document with sha256 and set status to processing
    await tx
      .update(schema.document)
      .set({
        contentSha256: input.sha256,
        status: "processing",
      })
      .where(eq(schema.document.id, input.documentId));

    // Enqueue document_process job
    const jobId = await enqueue({
      kind: "document_process",
      payload: {
        documentId: input.documentId,
        storageKey: doc.storageKey,
        mimeType: doc.mimeType,
        originalFilename: doc.originalFilename,
        tenantId: actor.tenantId,
      },
      tenantId: actor.tenantId,
      matterId: doc.matterId,
      createdByUserId: actor.userId,
      idempotencyKey: `doc-process:${input.documentId}`,
    });

    // Link job to document
    await tx
      .update(schema.document)
      .set({ processingJobId: jobId })
      .where(eq(schema.document.id, input.documentId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.commitUpload",
      resourceType: "document",
      resourceId: input.documentId,
      metadata: { sha256: input.sha256, jobId },
    });

    return {
      documentId: input.documentId,
      status: "processing" as const,
      jobId,
      deduplicated: false,
    };
  });
}

// --- SPEC-005 §4b: manual correction creates a document_version and reprocesses ---

export async function applyCorrection(
  actor: ActorContext,
  input: DocumentApplyCorrectionRequest,
): Promise<DocumentApplyCorrectionResponse> {
  const correctedText = input.correctedText.trim();
  if (!correctedText) {
    throw validation("correctedText is required", ["correctedText"]);
  }

  const bytes = new TextEncoder().encode(correctedText);
  const digest = sha256(bytes);
  const storage = getStorage();
  const versionId = crypto.randomUUID();

  return withTenantContext(actor.tenantId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, input.documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!doc) {
      throw notFound("document");
    }

    const version = await nextDocumentVersion(tx, input.documentId);
    const storageKey = `${actor.tenantId}/${input.documentId}.manual-v${version}.txt`;

    await storage.putBytes(storageKey, bytes);

    await tx.insert(schema.documentVersion).values({
      id: versionId,
      tenantId: actor.tenantId,
      documentId: input.documentId,
      version,
      storageKey,
      contentSha256: digest,
      note: input.note ?? "manual text correction",
    });

    await tx
      .delete(schema.documentChunk)
      .where(eq(schema.documentChunk.documentId, input.documentId));

    await tx
      .update(schema.document)
      .set({
        storageKey,
        contentSha256: digest,
        mimeType: "text/plain",
        byteSize: bytes.byteLength,
        status: "processing",
        pageCount: null,
        ocrConfidence: null,
      })
      .where(eq(schema.document.id, input.documentId));

    const jobId = await enqueue({
      kind: "document_process",
      payload: {
        documentId: input.documentId,
        storageKey,
        mimeType: "text/plain",
        originalFilename: doc.originalFilename,
        tenantId: actor.tenantId,
      },
      tenantId: actor.tenantId,
      matterId: doc.matterId,
      createdByUserId: actor.userId,
      idempotencyKey: `doc-correction:${input.documentId}:v${version}`,
    });

    await tx
      .update(schema.document)
      .set({ processingJobId: jobId })
      .where(eq(schema.document.id, input.documentId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.applyCorrection",
      resourceType: "document",
      resourceId: input.documentId,
      metadata: {
        versionId,
        version,
        jobId,
        note: input.note,
      },
    });

    return {
      documentId: input.documentId,
      versionId,
      version,
      status: "processing",
      jobId,
      contentSha256: digest,
    };
  });
}

// --- SPEC-005 §8: explicit reprocess creates a version snapshot and requeues ---

export async function reprocessDocument(
  actor: ActorContext,
  input: DocumentReprocessRequest,
): Promise<DocumentReprocessResponse> {
  const versionId = crypto.randomUUID();

  return withTenantContext(actor.tenantId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, input.documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!doc) {
      throw notFound("document");
    }

    const version = await nextDocumentVersion(tx, input.documentId);

    await tx.insert(schema.documentVersion).values({
      id: versionId,
      tenantId: actor.tenantId,
      documentId: input.documentId,
      version,
      storageKey: doc.storageKey,
      contentSha256: doc.contentSha256,
      note: input.note ?? "manual reprocess requested",
    });

    await tx
      .delete(schema.documentChunk)
      .where(eq(schema.documentChunk.documentId, input.documentId));

    await tx
      .update(schema.document)
      .set({
        status: "processing",
        pageCount: null,
        ocrConfidence: null,
      })
      .where(eq(schema.document.id, input.documentId));

    const jobId = await enqueue({
      kind: "document_process",
      payload: {
        documentId: input.documentId,
        storageKey: doc.storageKey,
        mimeType: doc.mimeType,
        originalFilename: doc.originalFilename,
        tenantId: actor.tenantId,
      },
      tenantId: actor.tenantId,
      matterId: doc.matterId,
      createdByUserId: actor.userId,
      idempotencyKey: `doc-reprocess:${input.documentId}:v${version}`,
    });

    await tx
      .update(schema.document)
      .set({ processingJobId: jobId })
      .where(eq(schema.document.id, input.documentId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.reprocess",
      resourceType: "document",
      resourceId: input.documentId,
      metadata: {
        versionId,
        version,
        jobId,
        note: input.note,
      },
    });

    return {
      documentId: input.documentId,
      versionId,
      version,
      status: "processing",
      jobId,
    };
  });
}

// --- SPEC-005: list documents ---

export async function listDocuments(
  actor: ActorContext,
  input: DocumentListRequest,
): Promise<DocumentListResponse> {
  const limit = Math.min(input.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
  const cursor = input.cursor;
  const cursorDate = cursor ? new Date(cursor) : undefined;

  return withTenantContext(actor.tenantId, async (tx) => {
    const filters = [
      isNull(schema.document.deletedAt),
      input.matterId ? eq(schema.document.matterId, input.matterId) : undefined,
      input.status ? eq(schema.document.status, input.status) : undefined,
      cursorDate ? lt(schema.document.updatedAt, cursorDate) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.document)
      .where(and(...filters))
      .orderBy(desc(schema.document.updatedAt))
      .limit(limit + 1);

    const items = rows.slice(0, limit).map(toDocumentItem);
    const nextCursor =
      rows.length > limit ? (rows[limit - 1]?.updatedAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}

// --- SPEC-005: get single document ---

export async function getDocument(
  actor: ActorContext,
  documentId: string,
): Promise<DocumentGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!row) {
      throw notFound("document");
    }

    return {
      ...toDocumentItem(row),
      contentSha256: row.contentSha256 ?? undefined,
      storageKey: row.storageKey,
      processingJobId: row.processingJobId ?? undefined,
    };
  });
}

// --- SPEC-011 §5: batch document import — create upload slots for multiple files ---

export async function batchDocumentImport(
  actor: ActorContext,
  input: BatchDocumentImportRequest,
): Promise<BatchDocumentImportResponse> {
  const batchId = crypto.randomUUID();
  const matterId = input.matterId;
  const results: BatchDocumentImportFileResult[] = [];
  let successCount = 0;
  let failedCount = 0;

  for (const file of input.files) {
    try {
      if (!ALLOWED_MIMES.has(file.mime)) {
        throw new Error(`mime type '${file.mime}' is not allowed`);
      }
      if (file.byteSize > MAX_BYTE_SIZE) {
        throw new Error(`file size exceeds ${MAX_BYTE_SIZE} bytes`);
      }

      const documentId = crypto.randomUUID();
      const storageKey = makeStorageKey(actor.tenantId, documentId, file.filename);
      const storage = getStorage();
      const uploadUrl = await storage.presignUpload(storageKey);

      await withTenantContext(actor.tenantId, async (tx) => {
        await tx.insert(schema.document).values({
          id: documentId,
          tenantId: actor.tenantId,
          matterId,
          sourceKind: "upload",
          originalFilename: file.filename,
          mimeType: file.mime,
          byteSize: file.byteSize,
          storageKey,
          status: "uploaded",
          uploadedByUserId: actor.userId,
        });

        await writeAuditEvent(tx, {
          actorUserId: actor.userId,
          action: "document.batchImport",
          resourceType: "document",
          resourceId: documentId,
          metadata: { batchId, filename: file.filename, mime: file.mime, byteSize: file.byteSize },
        });
      });

      results.push({
        filename: file.filename,
        documentId,
        uploadUrl,
        storageKey,
        status: "pending",
      });
      successCount++;
    } catch (err) {
      results.push({
        filename: file.filename,
        documentId: "",
        uploadUrl: "",
        storageKey: "",
        status: "failed",
        error: err instanceof Error ? err.message : "unknown error",
      });
      failedCount++;
    }
  }

  return {
    batchId,
    matterId,
    results,
    totalFiles: input.files.length,
    successCount,
    failedCount,
  };
}

// --- SPEC-011 §5: batch document commit — verify sha256, dedup, enqueue jobs ---

export async function batchDocumentCommit(
  actor: ActorContext,
  input: BatchDocumentCommitRequest,
): Promise<BatchDocumentCommitResponse> {
  const matterId = input.matterId;
  const results: BatchDocumentCommitFileResult[] = [];
  let successCount = 0;
  let failedCount = 0;
  let deduplicatedCount = 0;

  for (const commit of input.commits) {
    try {
      const result = await commitUpload(actor, {
        documentId: commit.documentId,
        sha256: commit.sha256,
      });

      // Update matterId on the committed document (may differ from commit.documentId in dedup case)
      await withTenantContext(actor.tenantId, async (tx) => {
        await tx
          .update(schema.document)
          .set({ matterId })
          .where(eq(schema.document.id, result.documentId));
      });

      let filename = "";
      try {
        await withTenantContext(actor.tenantId, async (tx) => {
          const [doc] = await tx
            .select({ filename: schema.document.originalFilename })
            .from(schema.document)
            .where(eq(schema.document.id, result.documentId))
            .limit(1);
          filename = doc?.filename ?? "";
        });
      } catch {
        // ignore
      }

      results.push({
        documentId: result.documentId,
        filename,
        status: result.status,
        jobId: result.jobId,
        deduplicated: result.deduplicated,
      });

      if (result.deduplicated) {
        deduplicatedCount++;
      }
      successCount++;
    } catch (err) {
      // Fetch filename for error reporting
      let filename = "";
      try {
        await withTenantContext(actor.tenantId, async (tx) => {
          const [doc] = await tx
            .select({ filename: schema.document.originalFilename })
            .from(schema.document)
            .where(eq(schema.document.id, commit.documentId))
            .limit(1);
          filename = doc?.filename ?? "";
        });
      } catch {
        // ignore
      }

      results.push({
        documentId: commit.documentId,
        filename,
        status: "failed",
        jobId: undefined,
        deduplicated: false,
        error: err instanceof Error ? err.message : "unknown error",
      });
      failedCount++;
    }
  }

  // Audit the batch commit
  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.batchCommit",
      resourceType: "document",
      resourceId: input.batchId,
      metadata: {
        batchId: input.batchId,
        matterId,
        totalFiles: input.commits.length,
        successCount,
        failedCount,
        deduplicatedCount,
      },
    });
  });

  return {
    batchId: input.batchId,
    results,
    totalFiles: input.commits.length,
    successCount,
    failedCount,
    deduplicatedCount,
  };
}

// --- SPEC-010 Part A: presign download — short-lived presigned GET ---

const PRESIGN_DOWNLOAD_TTL_SECONDS = 300; // 5 minutes

export async function presignDownload(
  actor: ActorContext,
  documentId: string,
): Promise<DocumentPresignDownloadResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!doc) {
      throw notFound("document");
    }

    const storage = getStorage();
    const downloadUrl = await storage.presignDownload(doc.storageKey);

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "document.viewed",
      resourceType: "document",
      resourceId: documentId,
      metadata: { filename: doc.originalFilename },
    });

    return {
      documentId,
      downloadUrl,
      mimeType: doc.mimeType ?? undefined,
      originalFilename: doc.originalFilename,
      expiresInSeconds: PRESIGN_DOWNLOAD_TTL_SECONDS,
    };
  });
}

// --- SPEC-010 Part A: citation list — list citation spans by document or AI run ---

type CitationSpanRow = typeof schema.citationSpan.$inferSelect;

function toCitationSpanItem(row: CitationSpanRow): CitationSpanItem {
  return {
    id: row.id,
    documentId: row.documentId,
    chunkId: row.chunkId ?? undefined,
    page: row.page ?? undefined,
    snippet: row.snippet ?? undefined,
    verification: row.verification as "unverified" | "verified" | "refuted",
    createdAt: row.createdAt.toISOString(),
  };
}

export async function listCitations(
  actor: ActorContext,
  input: CitationListRequest,
): Promise<CitationListResponse> {
  const limit = Math.min(input.limit ?? DEFAULT_LIMIT, MAX_LIMIT);
  const cursor = input.cursor;
  const cursorDate = cursor ? new Date(cursor) : undefined;

  return withTenantContext(actor.tenantId, async (tx) => {
    const filters = [
      input.documentId ? eq(schema.citationSpan.documentId, input.documentId) : undefined,
      input.aiRunId ? eq(schema.citationSpan.aiRunId, input.aiRunId) : undefined,
      cursorDate ? lt(schema.citationSpan.createdAt, cursorDate) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.citationSpan)
      .where(and(...filters))
      .orderBy(desc(schema.citationSpan.createdAt))
      .limit(limit + 1);

    const items = rows.slice(0, limit).map(toCitationSpanItem);
    const nextCursor =
      rows.length > limit ? (rows[limit - 1]?.createdAt.toISOString() ?? null) : null;

    return { items, nextCursor };
  });
}
