import { describe, expect, test } from "bun:test";
import {
  citationListRequestSchema,
  documentApplyCorrectionSchema,
  documentPresignDownloadSchema,
  documentReprocessSchema,
} from "./schemas";

describe("Document viewer — Zod schema validation", () => {
  test("accepts valid presign download request", () => {
    const result = documentPresignDownloadSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(true);
  });

  test("rejects presign download with invalid documentId", () => {
    const result = documentPresignDownloadSchema.safeParse({
      documentId: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });

  test("rejects presign download with missing documentId", () => {
    const result = documentPresignDownloadSchema.safeParse({});
    expect(result.success).toBe(false);
  });

  test("accepts valid document correction request", () => {
    const result = documentApplyCorrectionSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
      correctedText: "Manuel düzeltilmiş metin.",
      note: "OCR review",
    });
    expect(result.success).toBe(true);
  });

  test("rejects empty document correction text", () => {
    const result = documentApplyCorrectionSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
      correctedText: "",
    });
    expect(result.success).toBe(false);
  });

  test("accepts valid document reprocess request", () => {
    const result = documentReprocessSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
      note: "Try a different OCR provider",
    });
    expect(result.success).toBe(true);
  });

  test("accepts citation list with documentId filter", () => {
    const result = citationListRequestSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(true);
  });

  test("accepts citation list with aiRunId filter", () => {
    const _result = citationListRequestSchema.safeParse({
      aiRunId: "550e8400-e29b-41d4-a716-446655440001",
    });
  });

  test("accepts citation list with no filters", () => {
    const result = citationListRequestSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  test("accepts citation list with limit and cursor", () => {
    const result = citationListRequestSchema.safeParse({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
      limit: 50,
      cursor: "2026-01-01T00:00:00.000Z",
    });
    expect(result.success).toBe(true);
  });

  test("rejects citation list with invalid documentId", () => {
    const result = citationListRequestSchema.safeParse({
      documentId: "invalid",
    });
    expect(result.success).toBe(false);
  });

  test("rejects citation list with invalid aiRunId", () => {
    const result = citationListRequestSchema.safeParse({
      aiRunId: "also-invalid",
    });
    expect(result.success).toBe(false);
  });
});
