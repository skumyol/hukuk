import { describe, expect, test } from "bun:test";
import { batchDocumentCommitSchema, batchDocumentImportSchema } from "./schemas";

describe("Batch document import — Zod schema validation", () => {
  test("accepts valid batch import request with matterId", () => {
    const result = batchDocumentImportSchema.safeParse({
      matterId: "550e8400-e29b-41d4-a716-446655440000",
      files: [
        { filename: "dilekçe.pdf", mime: "application/pdf", byteSize: 1024 },
        { filename: "evrak.udf", mime: "application/x-udf", byteSize: 2048 },
      ],
    });
    expect(result.success).toBe(true);
  });

  test("accepts valid batch import request without matterId (unfiled inbox)", () => {
    const result = batchDocumentImportSchema.safeParse({
      files: [{ filename: "dilekçe.pdf", mime: "application/pdf", byteSize: 1024 }],
    });
    expect(result.success).toBe(true);
  });

  test("rejects empty files array", () => {
    const result = batchDocumentImportSchema.safeParse({
      files: [],
    });
    expect(result.success).toBe(false);
  });

  test("rejects more than 200 files", () => {
    const files = Array.from({ length: 201 }, (_, i) => ({
      filename: `file${i}.pdf`,
      mime: "application/pdf",
      byteSize: 100,
    }));
    const result = batchDocumentImportSchema.safeParse({ files });
    expect(result.success).toBe(false);
  });

  test("rejects file with zero byteSize", () => {
    const result = batchDocumentImportSchema.safeParse({
      files: [{ filename: "test.pdf", mime: "application/pdf", byteSize: 0 }],
    });
    expect(result.success).toBe(false);
  });

  test("rejects file with empty filename", () => {
    const result = batchDocumentImportSchema.safeParse({
      files: [{ filename: "", mime: "application/pdf", byteSize: 100 }],
    });
    expect(result.success).toBe(false);
  });

  test("rejects invalid matterId", () => {
    const result = batchDocumentImportSchema.safeParse({
      matterId: "not-a-uuid",
      files: [{ filename: "test.pdf", mime: "application/pdf", byteSize: 100 }],
    });
    expect(result.success).toBe(false);
  });
});

describe("Batch document commit — Zod schema validation", () => {
  test("accepts valid batch commit request", () => {
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-123",
      matterId: "550e8400-e29b-41d4-a716-446655440000",
      commits: [
        { documentId: "550e8400-e29b-41d4-a716-446655440001", sha256: "a".repeat(64) },
        { documentId: "550e8400-e29b-41d4-a716-446655440002", sha256: "b".repeat(64) },
      ],
    });
    expect(result.success).toBe(true);
  });

  test("accepts batch commit without matterId", () => {
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-456",
      commits: [{ documentId: "550e8400-e29b-41d4-a716-446655440001", sha256: "a".repeat(64) }],
    });
    expect(result.success).toBe(true);
  });

  test("rejects empty commits array", () => {
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-789",
      commits: [],
    });
    expect(result.success).toBe(false);
  });

  test("rejects sha256 with wrong length", () => {
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-abc",
      commits: [{ documentId: "550e8400-e29b-41d4-a716-446655440001", sha256: "too-short" }],
    });
    expect(result.success).toBe(false);
  });

  test("rejects invalid documentId", () => {
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-def",
      commits: [{ documentId: "not-a-uuid", sha256: "a".repeat(64) }],
    });
    expect(result.success).toBe(false);
  });

  test("rejects more than 200 commits", () => {
    const commits = Array.from({ length: 201 }, (_, _i) => ({
      documentId: "550e8400-e29b-41d4-a716-446655440000",
      sha256: "a".repeat(64),
    }));
    const result = batchDocumentCommitSchema.safeParse({
      batchId: "batch-large",
      commits,
    });
    expect(result.success).toBe(false);
  });
});
