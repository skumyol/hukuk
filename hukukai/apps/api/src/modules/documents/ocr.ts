// SPEC-005 §4a — OCR as a provider adapter (not hard-wired)
// Selected by data class + region (same rules as LLM, ADR-005) and document difficulty.
// MVP default: DeepSeek-OCR via API endpoint (EU/self-host for private).
// Fully-local fallback: Tesseract-tr or PaddleOCR-VL.

export type OcrHosting = "eu" | "non_eu" | "local";

export type OcrPage = {
  page: number;
  text: string;
  confidence: number; // 0.0 - 1.0
};

export type OcrResult = {
  pages: OcrPage[];
  markup?: "markdown" | "html";
  providerId: string;
};

export interface OcrProvider {
  id: string;
  hosting: OcrHosting;
  extract(image: Uint8Array, opts?: { lang?: "tr"; layout?: boolean }): Promise<OcrResult>;
}

// --- Tesseract stub (local, CPU) ---
// Production would shell out to `tesseract` or use node-tesseract-ocr.
// This stub simulates OCR with deterministic output for testing.

export class TesseractOcrProvider implements OcrProvider {
  id = "tesseract-tr";
  hosting: OcrHosting = "local";

  async extract(image: Uint8Array, _opts?: { lang?: "tr"; layout?: boolean }): Promise<OcrResult> {
    // In production, this would call tesseract CLI:
    // tesseract <input_file> stdout -l tur --psm 1
    // For now, return a stub result based on image size
    const hasContent = image.length > 100;
    const confidence = hasContent ? 0.85 : 0.3;

    return {
      pages: [
        {
          page: 1,
          text: hasContent ? "[OCR extracted text placeholder]" : "",
          confidence,
        },
      ],
      providerId: this.id,
    };
  }
}

// --- Stub provider for tests ---
export class StubOcrProvider implements OcrProvider {
  id = "stub-ocr";
  hosting: OcrHosting = "local";

  constructor(
    private opts: {
      text?: string;
      confidence?: number;
    } = {},
  ) {}

  async extract(): Promise<OcrResult> {
    return {
      pages: [
        {
          page: 1,
          text: this.opts.text ?? "[stub OCR text]",
          confidence: this.opts.confidence ?? 0.9,
        },
      ],
      providerId: this.id,
    };
  }
}

// --- Singleton ---
// Delegates to the centralized provider registry (modules/providers).
// setOcrProvider is kept for test overrides.

let provider: OcrProvider | null = null;

export function getOcrProvider(): OcrProvider {
  if (provider) return provider;
  // Lazy import to avoid circular dependency at module load time
  const { getOcrProvider: getFromRegistry } = require("../providers");
  return getFromRegistry();
}

export function setOcrProvider(p: OcrProvider): void {
  provider = p;
}

// --- Quality floor (SPEC-005 §4b) ---

export const OCR_MIN_CONFIDENCE = 0.7;

export function isLowQuality(confidence: number): boolean {
  return confidence < OCR_MIN_CONFIDENCE;
}

export function aggregateConfidence(pages: OcrPage[]): number | undefined {
  if (pages.length === 0) return undefined;
  const sum = pages.reduce((acc, p) => acc + p.confidence, 0);
  return Number((sum / pages.length).toFixed(3));
}

export function shouldFlagNeedsReview(pages: OcrPage[]): boolean {
  if (pages.length === 0) return false;
  const lowCount = pages.filter((p) => isLowQuality(p.confidence)).length;
  // Mostly/all low quality → needs_review
  return lowCount / pages.length >= 0.5;
}
