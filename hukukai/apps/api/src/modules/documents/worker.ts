import { eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { chunkText } from "./chunker";
import { getEmbeddingProvider, vectorToPg } from "./embedding";
import { detectType, extract, normalizeText } from "./pipeline";
import { getStorage } from "./storage";

// SPEC-005 §4 — Full document processing pipeline
// Stages: detect → extract → (ocr-fallback) → normalize → chunk → embed → index
// Each stage is idempotent; the handler can resume from the last completed stage.

export type DocumentProcessPayload = {
  documentId: string;
  storageKey: string;
  mimeType?: string;
  originalFilename: string;
  tenantId: string;
};

export async function processDocument(
  payload: DocumentProcessPayload,
  logger: { info: (msg: string) => void; error: (msg: string) => void },
): Promise<void> {
  const { documentId, storageKey, mimeType, tenantId } = payload;

  // Stage 1: Fetch bytes from storage
  logger.info(`document_process: fetching ${storageKey}`);
  const storage = getStorage();
  const bytes = await storage.getBytes(storageKey);

  // Stage 2: Detect type
  const detectedType = detectType(bytes, mimeType);
  logger.info(`document_process: detected type=${detectedType}`);

  // Stage 3: Extract text
  const extraction = await extract(bytes, detectedType, mimeType);
  logger.info(
    `document_process: extracted ${extraction.text.length} chars, needsOcr=${extraction.needsOcr}`,
  );

  // Stage 4: OCR fallback (stub — production would call OcrProvider)
  if (extraction.needsOcr) {
    logger.info(
      "document_process: OCR fallback needed but not yet implemented, marking needs_review",
    );
    await updateDocumentStatus(tenantId, documentId, "needs_review", extraction.pageCount);
    return;
  }

  // Stage 5: Normalize
  const normalized = normalizeText(extraction.text);
  logger.info(`document_process: normalized to ${normalized.length} chars`);

  if (!normalized) {
    logger.error("document_process: no text after normalization, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed", extraction.pageCount);
    return;
  }

  // Stage 6: Chunk
  const chunks = chunkText(normalized, { page: extraction.pages[0]?.page });
  logger.info(`document_process: chunked into ${chunks.length} chunks`);

  if (chunks.length === 0) {
    logger.error("document_process: no chunks produced, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed", extraction.pageCount);
    return;
  }

  // Stage 7: Embed
  const provider = getEmbeddingProvider();
  const texts = chunks.map((c) => c.text);
  const embeddings = await provider.embed(texts);
  logger.info(`document_process: embedded ${embeddings.length} chunks with ${provider.id}`);

  // Stage 8: Index — persist chunks to document_chunk table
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
        embedding: vectorToPg(embedding),
        embeddingModelVersion: provider.modelVersion,
        lowConfidence: false,
      });
    }

    // Update document status to ready
    await tx
      .update(schema.document)
      .set({
        status: "ready",
        pageCount: extraction.pageCount || chunks.length,
        ocrConfidence: null,
      })
      .where(eq(schema.document.id, documentId));
  });

  logger.info(`document_process: complete, document ${documentId} is ready`);
}

async function updateDocumentStatus(
  tenantId: string,
  documentId: string,
  status: "ready" | "needs_review" | "failed",
  pageCount?: number,
): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    await tx
      .update(schema.document)
      .set({
        status,
        pageCount: pageCount ?? null,
      })
      .where(eq(schema.document.id, documentId));
  });
}
