import { eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { getEmbeddingProvider, vectorToPg } from "../documents/embedding";
import { normalizeText } from "../documents/pipeline";
import { getStorage } from "../documents/storage";
import { type AudioChunk, chunkAudioSegments } from "./chunker";
import {
  aggregateTranscriptionConfidence,
  getWhisperProvider,
  shouldFlagTranscriptionNeedsReview,
  type WhisperSegment,
} from "./whisper";

// SPEC-015 §4 — Audio transcription pipeline
// upload → whisper → normalize → chunk (by segment/time + token budget) → embed → index
// Idempotent, retryable, audited (SPEC-008).

export type TranscribePayload = {
  documentId: string;
  storageKey: string;
  originalFilename: string;
  tenantId: string;
  matterId: string;
  uploadedByUserId?: string;
};

export async function processTranscription(
  payload: TranscribePayload,
  logger: { info: (msg: string) => void; error: (msg: string) => void },
): Promise<void> {
  const { documentId, storageKey, tenantId } = payload;

  // Stage 1: Fetch audio bytes
  logger.info(`transcribe: fetching audio ${storageKey}`);
  const storage = getStorage();
  const audioBytes = await storage.getBytes(storageKey);

  // Stage 2: Transcribe with Whisper
  logger.info("transcribe: running Whisper transcription");
  const provider = getWhisperProvider();
  const result = await provider.transcribe(audioBytes, { language: "tr", wordTimestamps: true });
  logger.info(
    `transcribe: ${result.segments.length} segments, duration=${result.durationSec}s, model=${result.modelId}`,
  );

  if (result.segments.length === 0) {
    logger.error("transcribe: no segments produced, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed");
    return;
  }

  // Stage 3: Normalize segment text
  const normalizedSegments: WhisperSegment[] = result.segments.map((seg) => ({
    ...seg,
    text: normalizeText(seg.text),
  }));

  const fullText = normalizedSegments.map((s) => s.text).join(" ");
  if (!fullText.trim()) {
    logger.error("transcribe: no text after normalization, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed");
    return;
  }

  // Stage 4: Chunk by segment boundaries + token budget
  const chunks: AudioChunk[] = chunkAudioSegments(normalizedSegments);
  logger.info(`transcribe: chunked into ${chunks.length} audio chunks`);

  if (chunks.length === 0) {
    logger.error("transcribe: no chunks produced, marking failed");
    await updateDocumentStatus(tenantId, documentId, "failed");
    return;
  }

  // Quality check
  const overallConfidence = aggregateTranscriptionConfidence(normalizedSegments);
  const needsReview = shouldFlagTranscriptionNeedsReview(normalizedSegments);
  if (needsReview) {
    logger.info(`transcribe: low confidence (${overallConfidence}), marking needs_review`);
  }

  // Stage 5: Embed
  const embeddingProvider = getEmbeddingProvider();
  const texts = chunks.map((c) => c.text);
  const embeddings = await embeddingProvider.embed(texts);
  logger.info(`transcribe: embedded ${embeddings.length} chunks with ${embeddingProvider.id}`);

  // Stage 6: Index — persist chunks with audio timestamps
  await withTenantContext(tenantId, async (tx) => {
    // Delete existing chunks (idempotent re-run)
    await tx.delete(schema.documentChunk).where(eq(schema.documentChunk.documentId, documentId));

    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      const embedding = embeddings[i];
      await tx.insert(schema.documentChunk).values({
        tenantId,
        documentId,
        chunkIndex: chunk.chunkIndex,
        page: null,
        text: chunk.text,
        tokenCount: chunk.tokenCount,
        embedding: vectorToPg(embedding),
        embeddingModelVersion: embeddingProvider.modelVersion,
        lowConfidence: chunk.lowConfidence,
        audioStartSec: chunk.audioStartSec.toString(),
        audioEndSec: chunk.audioEndSec.toString(),
      });
    }

    // Update document status
    const status = needsReview ? "needs_review" : "ready";
    await tx
      .update(schema.document)
      .set({
        status,
        ocrConfidence: overallConfidence?.toString() ?? null,
      })
      .where(eq(schema.document.id, documentId));
  });

  logger.info(
    `transcribe: complete, document ${documentId} status=${needsReview ? "needs_review" : "ready"}`,
  );
}

async function updateDocumentStatus(
  tenantId: string,
  documentId: string,
  status: "ready" | "needs_review" | "failed",
): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    await tx.update(schema.document).set({ status }).where(eq(schema.document.id, documentId));
  });
}
