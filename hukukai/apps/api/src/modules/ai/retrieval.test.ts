import { describe, expect, test } from "bun:test";
import type { RerankCandidate } from "./reranker";
import { StubRerankerProvider } from "./reranker";
import { queryTransform, rrfFuse } from "./retrieval";

describe("queryTransform", () => {
  test("returns normalized query with stopwords removed", () => {
    const result = queryTransform("ve için dava açma süresi");
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toContain("dava");
    expect(result[0]).toContain("açma");
    expect(result[0]).toContain("süresi");
    expect(result[0]).not.toContain("ve");
    expect(result[0]).not.toContain("için");
  });

  test("handles Turkish characters", () => {
    const result = queryTransform("icra takibi ve iflas");
    expect(result[0]).toContain("icra");
    expect(result[0]).toContain("takibi");
    expect(result[0]).toContain("iflas");
  });

  test("returns original for short queries", () => {
    const result = queryTransform("ok");
    expect(result.length).toBe(1);
  });

  test("produces sub-query for long queries", () => {
    const result = queryTransform("taraflar arasındaki uyuşmazlık konusu olan alacak davası");
    expect(result.length).toBe(2);
  });
});

describe("rrfFuse", () => {
  test("fuses FTS and vector results with RRF scoring", () => {
    const ftsResults = [
      { chunkId: "c1", documentId: "d1", page: 1, text: "foo", source: "tenant" as const, rank: 0 },
      { chunkId: "c2", documentId: "d1", page: 2, text: "bar", source: "tenant" as const, rank: 1 },
    ];
    const vectorResults = [
      { chunkId: "c2", documentId: "d1", page: 2, text: "bar", source: "tenant" as const, rank: 0 },
      { chunkId: "c3", documentId: "d2", page: 1, text: "baz", source: "tenant" as const, rank: 1 },
    ];

    const fused = rrfFuse(ftsResults, vectorResults);

    expect(fused).toHaveLength(3);
    // c2 appears in both → higher score
    const c2 = fused.find((f) => f.chunkId === "c2");
    const c1 = fused.find((f) => f.chunkId === "c1");
    expect(c2).toBeDefined();
    expect(c1).toBeDefined();
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    expect(c2!.rrfScore).toBeGreaterThan(c1!.rrfScore);
  });

  test("handles empty results", () => {
    const fused = rrfFuse([], []);
    expect(fused).toHaveLength(0);
  });

  test("deduplicates by chunkId", () => {
    const ftsResults = [
      { chunkId: "c1", documentId: "d1", page: 1, text: "foo", source: "tenant" as const, rank: 0 },
    ];
    const vectorResults = [
      { chunkId: "c1", documentId: "d1", page: 1, text: "foo", source: "tenant" as const, rank: 0 },
    ];

    const fused = rrfFuse(ftsResults, vectorResults);
    expect(fused).toHaveLength(1);
    // Same chunk in both → score is 2/(k+1)
    expect(fused[0].rrfScore).toBeCloseTo(2 / 61, 5);
  });
});

describe("StubRerankerProvider", () => {
  test("ranks by lexical overlap", async () => {
    const reranker = new StubRerankerProvider();
    const candidates: RerankCandidate[] = [
      {
        chunkId: "c1",
        documentId: "d1",
        page: 1,
        text: "dava süresi hesaplama",
        source: "tenant",
        rrfScore: 0.1,
      },
      {
        chunkId: "c2",
        documentId: "d1",
        page: 2,
        text: "tamamen alakasız metin",
        source: "tenant",
        rrfScore: 0.05,
      },
      {
        chunkId: "c3",
        documentId: "d2",
        page: 1,
        text: "dava açma süresi ve usul",
        source: "tenant",
        rrfScore: 0.08,
      },
    ];

    const reranked = await reranker.rerank("dava süresi", candidates);

    expect(reranked).toHaveLength(3);
    // c1 and c3 have overlap, c2 does not
    expect(reranked[0].chunkId).toBe("c1");
    expect(reranked[1].chunkId).toBe("c3");
    expect(reranked[2].chunkId).toBe("c2");
  });

  test("returns empty for empty candidates", async () => {
    const reranker = new StubRerankerProvider();
    const reranked = await reranker.rerank("test", []);
    expect(reranked).toHaveLength(0);
  });

  test("rerankScore is between 0 and 1", async () => {
    const reranker = new StubRerankerProvider();
    const candidates: RerankCandidate[] = [
      {
        chunkId: "c1",
        documentId: "d1",
        page: 1,
        text: "test query overlap",
        source: "tenant",
        rrfScore: 0.1,
      },
    ];

    const reranked = await reranker.rerank("test query", candidates);
    expect(reranked[0].rerankScore).toBeGreaterThanOrEqual(0);
    expect(reranked[0].rerankScore).toBeLessThanOrEqual(1);
  });
});
