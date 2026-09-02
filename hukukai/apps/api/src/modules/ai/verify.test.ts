import { describe, expect, test } from "bun:test";
import type { RetrievedChunk } from "./retrieval";
import {
  type CitationInput,
  type ClaimInput,
  evaluateAnswerContract,
  verifyCitation,
  verifyClaims,
} from "./verify";

const mockChunks: RetrievedChunk[] = [
  {
    chunkId: "c1",
    documentId: "d1",
    page: 1,
    text: "Dava açma süresi 10 gündür",
    source: "tenant",
    rerankScore: 0.9,
  },
  {
    chunkId: "c2",
    documentId: "d1",
    page: 2,
    text: "Taraflar arasında imzalanan sözleşme",
    source: "tenant",
    rerankScore: 0.8,
  },
  {
    chunkId: "c3",
    documentId: "d2",
    page: 5,
    text: "İcra takibi 15 gün içinde yapılır",
    source: "tenant",
    rerankScore: 0.7,
  },
];

describe("verifyCitation", () => {
  test("verified when chunk exists and page is valid", () => {
    const citation: CitationInput = {
      documentId: "d1",
      chunkId: "c1",
      page: 1,
      snippet: "Dava açma süresi",
    };
    const pageCounts = new Map([["d1", 10]]);
    const result = verifyCitation(citation, mockChunks, pageCounts);
    expect(result.verification).toBe("verified");
  });

  test("rejected when chunk not in retrieved set", () => {
    const citation: CitationInput = {
      documentId: "d1",
      chunkId: "nonexistent",
      page: 1,
    };
    const result = verifyCitation(citation, mockChunks, new Map());
    expect(result.verification).toBe("rejected");
    expect(result.reason).toContain("not in retrieved set");
  });

  test("rejected when page exceeds page_count", () => {
    const citation: CitationInput = {
      documentId: "d1",
      chunkId: "c1",
      page: 99,
    };
    const pageCounts = new Map([["d1", 10]]);
    const result = verifyCitation(citation, mockChunks, pageCounts);
    expect(result.verification).toBe("rejected");
    expect(result.reason).toContain("exceeds document page_count");
  });

  test("warning when snippet similarity is low", () => {
    const citation: CitationInput = {
      documentId: "d1",
      chunkId: "c1",
      page: 1,
      snippet: "completely different text about cooking recipes",
    };
    const result = verifyCitation(citation, mockChunks, new Map());
    expect(result.verification).toBe("warning");
    expect(result.reason).toContain("similarity");
  });

  test("rejected when documentId mismatch", () => {
    const citation: CitationInput = {
      documentId: "wrong-doc",
      chunkId: "c1",
      page: 1,
    };
    const result = verifyCitation(citation, mockChunks, new Map());
    expect(result.verification).toBe("rejected");
    expect(result.reason).toContain("documentId mismatch");
  });
});

describe("verifyClaims", () => {
  test("verified claim with matching chunk", () => {
    const claims: ClaimInput[] = [
      { claimText: "Dava açma süresi 10 gündür", citedChunkIds: ["c1"] },
    ];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("verified");
  });

  test("rejected when no citations", () => {
    const claims: ClaimInput[] = [{ claimText: "Some claim", citedChunkIds: [] }];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("rejected");
    expect(results[0].reason).toContain("no citations");
  });

  test("rejected when cited chunks not in retrieved set", () => {
    const claims: ClaimInput[] = [{ claimText: "Some claim", citedChunkIds: ["nonexistent"] }];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("rejected");
  });

  test("warning when number not found in cited source", () => {
    const claims: ClaimInput[] = [
      { claimText: "Dava açma süresi 99 gündür", citedChunkIds: ["c1"] },
    ];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("warning");
    expect(results[0].reason).toContain("numbers not found");
  });

  test("warning when date not found in cited source", () => {
    const claims: ClaimInput[] = [
      {
        claimText: "Taraflar arasında imzalanan sözleşme 01.01.2020 tarihinde yapıldı",
        citedChunkIds: ["c2"],
      },
    ];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("warning");
    expect(results[0].reason).toContain("dates not found");
  });

  test("warning when low overlap with cited chunks", () => {
    const claims: ClaimInput[] = [
      { claimText: "quantum physics and string theory", citedChunkIds: ["c1"] },
    ];
    const results = verifyClaims(claims, mockChunks);
    expect(results[0].verification).toBe("warning");
    expect(results[0].reason).toContain("low overlap");
  });
});

describe("evaluateAnswerContract", () => {
  test("rejected when zero verified citations", () => {
    const result = evaluateAnswerContract(
      [{ documentId: "d1", chunkId: "c1", verification: "rejected" }],
      [{ claimText: "test", verification: "verified" }],
    );
    expect(result.status).toBe("rejected");
    expect(result.verification).toBe("rejected");
  });

  test("answered with warning when confidence is medium", () => {
    // 2/3 citations verified, 2/3 claims verified → 0.667*0.4 + 0.667*0.6 = 0.667
    const result = evaluateAnswerContract(
      [
        { documentId: "d1", chunkId: "c1", verification: "verified" },
        { documentId: "d1", chunkId: "c2", verification: "verified" },
        { documentId: "d1", chunkId: "c3", verification: "rejected" },
      ],
      [
        { claimText: "test", verification: "verified" },
        { claimText: "test2", verification: "verified" },
        { claimText: "test3", verification: "warning" },
      ],
    );
    expect(result.status).toBe("answered");
    expect(result.verification).toBe("warning");
  });

  test("answered with verified when confidence is high", () => {
    const result = evaluateAnswerContract(
      [
        { documentId: "d1", chunkId: "c1", verification: "verified" },
        { documentId: "d1", chunkId: "c2", verification: "verified" },
      ],
      [
        { claimText: "test", verification: "verified" },
        { claimText: "test2", verification: "verified" },
      ],
    );
    expect(result.status).toBe("answered");
    expect(result.verification).toBe("verified");
    expect(result.confidence).toBeGreaterThan(0.75);
  });

  test("rejected when confidence is below 0.50", () => {
    const result = evaluateAnswerContract(
      [
        { documentId: "d1", chunkId: "c1", verification: "verified" },
        { documentId: "d1", chunkId: "c2", verification: "rejected" },
        { documentId: "d1", chunkId: "c3", verification: "rejected" },
        { documentId: "d1", chunkId: "c4", verification: "rejected" },
      ],
      [
        { claimText: "test", verification: "rejected" },
        { claimText: "test2", verification: "rejected" },
        { claimText: "test3", verification: "rejected" },
        { claimText: "test4", verification: "rejected" },
      ],
    );
    expect(result.status).toBe("rejected");
  });
});
