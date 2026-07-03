import { describe, expect, test } from "bun:test";
import {
  aggregateConfidence,
  isLowQuality,
  OCR_MIN_CONFIDENCE,
  StubOcrProvider,
  shouldFlagNeedsReview,
  TesseractOcrProvider,
} from "./ocr";

describe("OCR adapter — TesseractOcrProvider", () => {
  test("returns result with provider id", async () => {
    const provider = new TesseractOcrProvider();
    const result = await provider.extract(new Uint8Array(200));
    expect(result.providerId).toBe("tesseract-tr");
    expect(result.pages).toHaveLength(1);
    expect(result.pages[0].page).toBe(1);
  });

  test("returns higher confidence for larger images", async () => {
    const provider = new TesseractOcrProvider();
    const result = await provider.extract(new Uint8Array(500));
    expect(result.pages[0].confidence).toBeGreaterThan(0.7);
  });

  test("returns low confidence for tiny images", async () => {
    const provider = new TesseractOcrProvider();
    const result = await provider.extract(new Uint8Array(10));
    expect(result.pages[0].confidence).toBeLessThan(0.5);
  });

  test("hosting is local", () => {
    const provider = new TesseractOcrProvider();
    expect(provider.hosting).toBe("local");
  });
});

describe("OCR adapter — StubOcrProvider", () => {
  test("returns configured text and confidence", async () => {
    const provider = new StubOcrProvider({ text: "test text", confidence: 0.95 });
    const result = await provider.extract();
    expect(result.pages[0].text).toBe("test text");
    expect(result.pages[0].confidence).toBe(0.95);
  });

  test("uses defaults when no config provided", async () => {
    const provider = new StubOcrProvider();
    const result = await provider.extract();
    expect(result.pages[0].text).toBe("[stub OCR text]");
    expect(result.pages[0].confidence).toBe(0.9);
  });
});

describe("OCR quality floor", () => {
  test("isLowQuality returns true below threshold", () => {
    expect(isLowQuality(0.5)).toBe(true);
    expect(isLowQuality(0.69)).toBe(true);
  });

  test("isLowQuality returns false at or above threshold", () => {
    expect(isLowQuality(0.7)).toBe(false);
    expect(isLowQuality(0.9)).toBe(false);
  });

  test("OCR_MIN_CONFIDENCE is 0.7", () => {
    expect(OCR_MIN_CONFIDENCE).toBe(0.7);
  });

  test("aggregateConfidence averages page confidences", () => {
    const pages = [
      { page: 1, text: "a", confidence: 0.8 },
      { page: 2, text: "b", confidence: 0.6 },
    ];
    expect(aggregateConfidence(pages)).toBe(0.7);
  });

  test("aggregateConfidence returns undefined for empty pages", () => {
    expect(aggregateConfidence([])).toBeUndefined();
  });

  test("shouldFlagNeedsReview returns true when majority are low quality", () => {
    const pages = [
      { page: 1, text: "a", confidence: 0.5 },
      { page: 2, text: "b", confidence: 0.4 },
    ];
    expect(shouldFlagNeedsReview(pages)).toBe(true);
  });

  test("shouldFlagNeedsReview returns false when minority are low quality", () => {
    const pages = [
      { page: 1, text: "a", confidence: 0.9 },
      { page: 2, text: "b", confidence: 0.8 },
      { page: 3, text: "c", confidence: 0.5 },
    ];
    expect(shouldFlagNeedsReview(pages)).toBe(false);
  });

  test("shouldFlagNeedsReview returns false for empty pages", () => {
    expect(shouldFlagNeedsReview([])).toBe(false);
  });
});
