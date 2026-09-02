import { eq, sql } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { type Chunk, chunkText } from "./chunker";
import { getEmbeddingProvider, vectorToPg } from "./embedding";
import {
  aggregateConfidence,
  getOcrProvider,
  isLowQuality,
  type OcrPage,
  shouldFlagNeedsReview,
} from "./ocr";
import {
  type DetectedType,
  detectType,
  type ExtractionResult,
  extract,
  normalizeText,
} from "./pipeline";
import { getStorage } from "./storage";
import { deriveUdfMetaSuggestions, type UdfMetaSuggestion } from "./udf-meta-suggestions";

// SPEC-005 §4 — Full document processing pipeline
// Stages: detect → extract → ocr-fallback → normalize → chunk → embed → index
// Each stage is idempotent; the handler can resume from the last completed stage
// using the stage checkpoint stored in the job payload.

export type PipelineStage =
  | "detect"
  | "extract"
  | "ocr"
  | "normalize"
  | "chunk"
  | "embed"
  | "index";

const STAGE_ORDER: PipelineStage[] = [
  "detect",
  "extract",
  "ocr",
  "normalize",
  "chunk",
  "embed",
  "index",
];

export type StageCheckpoint = {
  lastCompletedStage: PipelineStage | null;
  detectedType?: string;
  extraction?: {
    text: string;
    pages: { page: number; text: string; confidence?: number }[];
    pageCount: number;
    detectedType: string;
    needsOcr: boolean;
    meta?: Record<string, string>;
    malformed?: boolean;
  };
  udfMetaSuggestions?: UdfMetaSuggestion[];
  ocrPages?: OcrPage[];
  normalizedText?: string;
  chunks?: Chunk[];
  ocrConfidence?: number;
};

export type DocumentProcessPayload = {
  jobId?: string;
  documentId: string;
  storageKey: string;
  mimeType?: string;
  originalFilename: string;
  tenantId: string;
  checkpoint?: StageCheckpoint;
};

export async function processDocument(
  payload: DocumentProcessPayload,
  logger: { info: (msg: string) => void; error: (msg: string) => void },
): Promise<void> {
  const { documentId, storageKey, mimeType, tenantId } = payload;
  const checkpoint: StageCheckpoint = payload.checkpoint ?? { lastCompletedStage: null };

  const shouldRun = (stage: PipelineStage): boolean => {
    if (!checkpoint.lastCompletedStage) return true;
    const lastIdx = STAGE_ORDER.indexOf(checkpoint.lastCompletedStage);
    const stageIdx = STAGE_ORDER.indexOf(stage);
    return stageIdx > lastIdx;
  };

  // Stage 1: Detect
  let detectedType: string;
  if (shouldRun("detect")) {
    logger.info(`document_process: detecting type for ${storageKey}`);
    const storage = getStorage();
    const bytes = await storage.getBytes(storageKey);
    detectedType = detectType(bytes, mimeType);
    checkpoint.detectedType = detectedType;
    checkpoint.lastCompletedStage = "detect";
    await persistCheckpoint(payload, checkpoint);
    logger.info(`document_process: detected type=${detectedType}`);
  } else {
    detectedType = checkpoint.detectedType ?? "unknown";
  }

  // Stage 2: Extract
  let extraction: ExtractionResult;
  if (shouldRun("extract")) {
    logger.info("document_process: extracting text");
    const storage = getStorage();
    const bytes = await storage.getBytes(storageKey);
    extraction = await extract(bytes, detectedType as DetectedType, mimeType);
    checkpoint.extraction = {
      text: extraction.text,
      pages: extraction.pages,
      pageCount: extraction.pageCount,
      detectedType: extraction.detectedType,
      needsOcr: extraction.needsOcr,
      meta: extraction.meta,
      malformed: extraction.malformed,
    };
    checkpoint.udfMetaSuggestions = deriveUdfMetaSuggestions(extraction.meta);
    checkpoint.lastCompletedStage = "extract";
    await persistCheckpoint(payload, checkpoint);
    logger.info(
      `document_process: extracted ${extraction.text.length} chars, needsOcr=${extraction.needsOcr}`,
    );
  } else {
    // biome-ignore lint/style/noNonNullAssertion: known non-null
    const e = checkpoint.extraction!;
    extraction = {
      text: e.text,
      pages: e.pages,
      pageCount: e.pageCount,
      detectedType: e.detectedType as ExtractionResult["detectedType"],
      needsOcr: e.needsOcr,
      meta: e.meta,
      malformed: e.malformed,
    };
    checkpoint.udfMetaSuggestions ??= deriveUdfMetaSuggestions(extraction.meta);
  }

  // Stage 3: OCR fallback
  let ocrPages: OcrPage[] = [];
  let ocrConfidence: number | undefined;
  if (shouldRun("ocr")) {
    if (extraction.needsOcr) {
      logger.info("document_process: running OCR fallback");
      const ocrProvider = getOcrProvider();
      const storage = getStorage();
      const bytes = await storage.getBytes(storageKey);
      const ocrResult = await ocrProvider.extract(bytes, { lang: "tr", layout: true });
      ocrPages = ocrResult.pages;
      ocrConfidence = aggregateConfidence(ocrPages);
      checkpoint.ocrPages = ocrPages;
      checkpoint.ocrConfidence = ocrConfidence;
      logger.info(
        `document_process: OCR completed, confidence=${ocrConfidence}, pages=${ocrPages.length}`,
      );
    } else {
      logger.info("document_process: OCR not needed, skipping");
    }
    checkpoint.lastCompletedStage = "ocr";
    await persistCheckpoint(payload, checkpoint);
  } else if (checkpoint.ocrPages) {
    ocrPages = checkpoint.ocrPages;
    ocrConfidence = checkpoint.ocrConfidence;
  }

  // OCR produced no usable text
  if (extraction.needsOcr && ocrPages.length === 0) {
    logger.error("document_process: OCR produced no pages, marking needs_review");
    await updateDocumentStatus(tenantId, documentId, "needs_review", extraction.pageCount);
    return;
  }

  // OCR quality floor check
  const ocrNeedsReview = extraction.needsOcr && shouldFlagNeedsReview(ocrPages);
  if (ocrNeedsReview) {
    logger.info("document_process: OCR quality below threshold, marking needs_review");
    await updateDocumentStatus(
      tenantId,
      documentId,
      "needs_review",
      extraction.pageCount || ocrPages.length,
      ocrConfidence,
    );
    return;
  }

  // Merge OCR text with extraction text
  let fullText = extraction.text;
  if (ocrPages.length > 0) {
    const ocrText = ocrPages.map((p) => p.text).join("\n\n");
    fullText = fullText ? `${fullText}\n\n${ocrText}` : ocrText;
  }

  // Stage 4: Normalize
  let normalized: string;
  if (shouldRun("normalize")) {
    normalized = normalizeText(fullText);
    checkpoint.normalizedText = normalized;
    checkpoint.lastCompletedStage = "normalize";
    await persistCheckpoint(payload, checkpoint);
    logger.info(`document_process: normalized to ${normalized.length} chars`);
  } else {
    normalized = checkpoint.normalizedText ?? normalizeText(fullText);
  }

  if (!normalized) {
    logger.error("document_process: no text after normalization, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed", extraction.pageCount, ocrConfidence);
    return;
  }

  // Stage 5: Chunk
  let chunks: Chunk[];
  if (shouldRun("chunk")) {
    chunks = chunkText(normalized, { page: extraction.pages[0]?.page });
    checkpoint.chunks = chunks;
    checkpoint.lastCompletedStage = "chunk";
    await persistCheckpoint(payload, checkpoint);
    logger.info(`document_process: chunked into ${chunks.length} chunks`);
  } else {
    chunks = checkpoint.chunks ?? chunkText(normalized);
  }

  if (chunks.length === 0) {
    logger.error("document_process: no chunks produced, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed", extraction.pageCount, ocrConfidence);
    return;
  }

  // Determine low-confidence chunks from OCR pages
  const lowConfidencePages = new Set(
    ocrPages.filter((p) => isLowQuality(p.confidence)).map((p) => p.page),
  );
  const lowConfidenceChunkIndices = new Set(
    chunks
      .filter((c) => c.page !== undefined && lowConfidencePages.has(c.page))
      .map((c) => c.chunkIndex),
  );
  const udfMetaSuggestions = checkpoint.udfMetaSuggestions ?? [];
  const udfMetaNeedsReview = udfMetaSuggestions.length > 0;

  // Stage 6: Embed
  const embeddingProvider = getEmbeddingProvider();
  const texts = chunks.map((c) => c.text);
  const embeddings = await embeddingProvider.embed(texts);
  checkpoint.lastCompletedStage = "embed";
  await persistCheckpoint(payload, checkpoint);
  logger.info(
    `document_process: embedded ${embeddings.length} chunks with ${embeddingProvider.id}`,
  );

  // Stage 7: Index — persist chunks to document_chunk table
  await withTenantContext(tenantId, async (tx) => {
    // Delete existing chunks (idempotent re-run)
    await tx.delete(schema.documentChunk).where(eq(schema.documentChunk.documentId, documentId));

    // Insert new chunks
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = embeddings[i];
      await tx.insert(schema.documentChunk).values({
        tenantId,
        documentId,
        chunkIndex: chunk.chunkIndex,
        page: chunk.page ?? null,
        text: chunk.text,
        tokenCount: chunk.tokenCount,
        tsv: sql`to_tsvector('turkish', ${chunk.text})`,
        embedding: vectorToPg(embedding),
        embeddingModelVersion: embeddingProvider.modelVersion,
        lowConfidence: lowConfidenceChunkIndices.has(chunk.chunkIndex),
      });
    }

    // Update document status
    const status = udfMetaNeedsReview ? "needs_review" : "ready";
    await tx
      .update(schema.document)
      .set({
        status,
        pageCount: extraction.pageCount || chunks.length,
        ocrConfidence: ocrConfidence?.toString() ?? null,
      })
      .where(eq(schema.document.id, documentId));

    if (udfMetaNeedsReview) {
      await writeAuditEvent(tx, {
        actorUserId: null,
        action: "document.udfMetaSuggestion",
        resourceType: "document",
        resourceId: documentId,
        metadata: {
          documentId,
          originalFilename: payload.originalFilename,
          suggestions: udfMetaSuggestions,
          meta: extraction.meta ?? {},
        },
      });
    }
  });

  checkpoint.lastCompletedStage = "index";
  await persistCheckpoint(payload, checkpoint);
  logger.info(
    `document_process: complete, document ${documentId} status=${udfMetaNeedsReview ? "needs_review" : "ready"}`,
  );
}

async function persistCheckpoint(
  payload: DocumentProcessPayload,
  checkpoint: StageCheckpoint,
): Promise<void> {
  if (!payload.jobId) return;

  await withTenantContext(payload.tenantId, async (tx) => {
    await tx
      .update(schema.job)
      .set({
        payload: {
          documentId: payload.documentId,
          storageKey: payload.storageKey,
          mimeType: payload.mimeType,
          originalFilename: payload.originalFilename,
          tenantId: payload.tenantId,
          checkpoint,
        },
        lastHeartbeatAt: new Date(),
      })
      // biome-ignore lint/style/noNonNullAssertion: known non-null
      .where(eq(schema.job.id, payload.jobId!));
  });
}

async function updateDocumentStatus(
  tenantId: string,
  documentId: string,
  status: "ready" | "needs_review" | "failed",
  pageCount?: number,
  ocrConfidence?: number,
): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    await tx
      .update(schema.document)
      .set({
        status,
        pageCount: pageCount ?? null,
        ocrConfidence: ocrConfidence?.toString() ?? null,
      })
      .where(eq(schema.document.id, documentId));
  });
}
