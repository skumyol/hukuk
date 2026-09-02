// SPEC-004 §6c — Masking preview (pre-flight before LLM call)
// Returns detected PII types/counts + masked text preview for avukat consent.
// No DB persistence, no audit — this is a read-only pre-flight check.

import type {
  AiMaskPreviewRequest,
  AiMaskPreviewResponse,
  MaskPreviewEntry,
} from "@hukukai/contracts";
import { confidenceWithNerCheck, maskWithNer } from "./masking";

const MASKING_CONFIDENCE_THRESHOLD = 0.85;

export async function maskPreview(request: AiMaskPreviewRequest): Promise<AiMaskPreviewResponse> {
  const dataClass: "public" | "private" = request.matterId ? "private" : "public";

  if (dataClass === "public") {
    return {
      dataClass: "public",
      masked: request.message,
      maskMap: [],
      confidence: 1.0,
      piiTypes: [],
      routingHint: "public",
      thresholdPassed: true,
    };
  }

  // Private data — run masking pipeline
  const result = await maskWithNer(request.message);
  const conf = confidenceWithNerCheck(result.map, request.message);

  // Aggregate PII types
  const typeCounts = new Map<string, number>();
  for (const entry of result.map) {
    typeCounts.set(entry.type, (typeCounts.get(entry.type) ?? 0) + 1);
  }
  const piiTypes = Array.from(typeCounts.entries()).map(([type, count]) => ({ type, count }));

  const thresholdPassed = conf >= MASKING_CONFIDENCE_THRESHOLD;
  const routingHint = thresholdPassed ? "external_masked" : "local_only";

  return {
    dataClass: "private",
    masked: result.masked,
    maskMap: result.map as MaskPreviewEntry[],
    confidence: conf,
    piiTypes,
    routingHint,
    thresholdPassed,
  };
}
