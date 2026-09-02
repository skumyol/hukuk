import { describe, expect, test } from "bun:test";
import { assembleContext, assembleSystemPrompt } from "./prompt-assembly";
import type { RetrievedChunk } from "./retrieval";

const mockChunks: RetrievedChunk[] = [
  {
    chunkId: "c1",
    documentId: "d1",
    page: 1,
    text: "Test content",
    source: "tenant",
    rerankScore: 0.9,
  },
  {
    chunkId: "c2",
    documentId: "d2",
    page: 3,
    text: "More content",
    source: "public",
    rerankScore: 0.8,
  },
];

describe("assembleSystemPrompt", () => {
  test("returns base prompt for public data", () => {
    const prompt = assembleSystemPrompt("public", false);
    expect(prompt).toContain("Türk hukuk asistanısın");
    expect(prompt).not.toContain("PII maskelenmiştir");
  });

  test("includes masking note for private masked data", () => {
    const prompt = assembleSystemPrompt("private", true);
    expect(prompt).toContain("PII maskelenmiştir");
    expect(prompt).toContain("__PII_XXXX___");
  });

  test("does not include masking note for private unmasked data", () => {
    const prompt = assembleSystemPrompt("private", false);
    expect(prompt).not.toContain("PII maskelenmiştir");
  });
});

describe("assembleContext", () => {
  test("formats chunks with index, documentId, chunkId, and page", () => {
    const context = assembleContext(mockChunks);
    expect(context).toContain("[CHUNK_1]");
    expect(context).toContain("documentId=d1");
    expect(context).toContain("chunkId=c1");
    expect(context).toContain("page=1");
    expect(context).toContain("[CHUNK_2]");
    expect(context).toContain("page=3");
  });

  test("handles missing page", () => {
    const chunks: RetrievedChunk[] = [
      {
        chunkId: "c1",
        documentId: "d1",
        page: undefined,
        text: "No page",
        source: "tenant",
        rerankScore: 0.9,
      },
    ];
    const context = assembleContext(chunks);
    expect(context).toContain("page=?");
  });

  test("handles empty chunks", () => {
    const context = assembleContext([]);
    expect(context).toBe("");
  });
});
