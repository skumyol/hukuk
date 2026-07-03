import type {
  DocumentCommitUploadRequest,
  DocumentCommitUploadResponse,
  DocumentGetResponse,
  DocumentItem,
  DocumentListRequest,
  DocumentListResponse,
  DocumentRequestUploadRequest,
  DocumentRequestUploadResponse,
} from "@hukukai/contracts";
import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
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
]);

const MAX_BYTE_SIZE = 100 * 1024 * 1024; // 100 MB

function validation(message: string, fields?: string[]): ApiErrorException {
  return new ApiErrorException(ErrorCodes.VALIDATION_ERROR, message, { fields }, 422);
}

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

type DocumentRow = typeof schema.document.$inferSelect;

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
  return withTenantContext(actor.tenantId, async (tx) => {
    const [doc] = await tx
      .select()
      .from(schema.document)
      .where(and(eq(schema.document.id, input.documentId), isNull(schema.document.deletedAt)))
      .limit(1);

    if (!doc) {
      throw notFound("document");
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
            lt(schema.document.id, input.documentId), // only match earlier docs
          ),
        )
        .limit(1);

      if (existing) {
        // Dedup: link to existing document, mark this one as quarantined
        await tx
          .update(schema.document)
          .set({ status: "quarantined", contentSha256: input.sha256 })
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
