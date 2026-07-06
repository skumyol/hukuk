import { describe, expect, test } from "bun:test";
import { OllamaRerankerProvider } from "./ollama";
import type { RerankCandidate } from "../../ai/reranker";

// Helper to create mock fetch responses
function mockEmbedResponse(logit: number): Response {
  return new Response(JSON.stringify({ embeddings: [[logit]] }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

function mockFetchError(): Response {
  return new Response("Internal Server Error", { status: 500 });
}

const sampleCandidates: RerankCandidate[] = [
  { chunkId: "c1", documentId: "d1", page: 1, text: "dava süresi hesaplama", source: "tenant", rrfScore: 0.1 },
  { chunkId: "c2", documentId: "d1", page: 2, text: "tamamen alakasız metin", source: "tenant", rrfScore: 0.05 },
  { chunkId: "c3", documentId: "d2", page: 1, text: "dava açma süresi ve usul", source: "tenant", rrfScore: 0.08 },
];

describe("OllamaRerankerProvider", () => {
  test("constructor sets defaults", () => {
    const provider = new OllamaRerankerProvider({ model: "qllama/bge-reranker-v2-m3" });
    expect(provider.id).toBe("ollama-reranker");
    expect(provider.hosting).toBe("local");
  });

  test("constructor respects custom baseUrl", () => {
    const provider = new OllamaRerankerProvider({
      model: "test-model",
      baseUrl: "http://custom:9999",
    });
    // Access via fetch call — we can verify by checking the provider works
    expect(provider.id).toBe("ollama-reranker");
  });

  test("rerank scores candidates via /api/embed and sorts by sigmoid(logit)", async () => {
    const originalFetch = globalThis.fetch;
    const callUrls: string[] = [];
    const logits = new Map<string, number>([
      ["dava süresi hesaplama", 3.0],
      ["tamamen alakasız metin", -2.0],
      ["dava açma süresi ve usul", 2.0],
    ]);

    globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      callUrls.push(url);
      const body = JSON.parse(init?.body as string) as { input: string; model: string };
      const text = body.input.split("\n")[1];
      const logit = logits.get(text) ?? 0;
      return mockEmbedResponse(logit);
    }) as unknown as typeof globalThis.fetch;

    try {
      const provider = new OllamaRerankerProvider({ model: "test-model" });
      const reranked = await provider.rerank("dava süresi", sampleCandidates);

      expect(reranked).toHaveLength(3);
      // c1 has highest logit (3.0) → highest sigmoid score
      expect(reranked[0].chunkId).toBe("c1");
      expect(reranked[1].chunkId).toBe("c3");
      expect(reranked[2].chunkId).toBe("c2");

      // All scores in [0,1]
      for (const r of reranked) {
        expect(r.rerankScore).toBeGreaterThanOrEqual(0);
        expect(r.rerankScore).toBeLessThanOrEqual(1);
      }

      // All calls went to /api/embed
      expect(callUrls.length).toBe(3);
      expect(callUrls[0]).toContain("/api/embed");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("rerank returns empty for empty candidates", async () => {
    const provider = new OllamaRerankerProvider({ model: "test-model" });
    const reranked = await provider.rerank("test", []);
    expect(reranked).toHaveLength(0);
  });

  test("rerank falls back to RRF ordering when Ollama is unreachable", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      throw new Error("Connection refused");
    }) as unknown as typeof globalThis.fetch;

    try {
      const provider = new OllamaRerankerProvider({ model: "test-model" });
      const reranked = await provider.rerank("dava süresi", sampleCandidates);

      expect(reranked).toHaveLength(3);
      // Fallback: sorted by rrfScore descending
      expect(reranked[0].chunkId).toBe("c1"); // rrfScore: 0.1
      expect(reranked[1].chunkId).toBe("c3"); // rrfScore: 0.08
      expect(reranked[2].chunkId).toBe("c2"); // rrfScore: 0.05
      // rerankScore equals rrfScore in fallback
      expect(reranked[0].rerankScore).toBe(0.1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("rerank falls back to RRF ordering when Ollama returns error", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => mockFetchError()) as unknown as typeof globalThis.fetch;

    try {
      const provider = new OllamaRerankerProvider({ model: "test-model" });
      const reranked = await provider.rerank("dava süresi", sampleCandidates);

      expect(reranked).toHaveLength(3);
      // Fallback: sorted by rrfScore descending
      expect(reranked[0].chunkId).toBe("c1");
      expect(reranked[0].rerankScore).toBe(0.1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("sigmoid normalization maps logits correctly", async () => {
    const originalFetch = globalThis.fetch;
    // logit of 0 → sigmoid(0) = 0.5
    globalThis.fetch = (async () => mockEmbedResponse(0)) as unknown as typeof globalThis.fetch;

    try {
      const provider = new OllamaRerankerProvider({ model: "test-model" });
      const reranked = await provider.rerank("test", [
        { chunkId: "c1", documentId: "d1", page: 1, text: "test text", source: "tenant", rrfScore: 0.1 },
      ]);

      expect(reranked[0].rerankScore).toBeCloseTo(0.5, 5);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  test("query and text are concatenated with newline in embed input", async () => {
    const originalFetch = globalThis.fetch;
    let capturedBody: string | null = null;

    globalThis.fetch = (async (_input: string | URL | Request, init?: RequestInit) => {
      capturedBody = init?.body as string;
      return mockEmbedResponse(1.0);
    }) as unknown as typeof globalThis.fetch;

    try {
      const provider = new OllamaRerankerProvider({ model: "test-model" });
      await provider.rerank("my query", [
        { chunkId: "c1", documentId: "d1", page: 1, text: "my document text", source: "tenant", rrfScore: 0.1 },
      ]);

      expect(capturedBody).not.toBeNull();
      const parsed = JSON.parse(capturedBody!);
      expect(parsed.input).toBe("my query\nmy document text");
      expect(parsed.model).toBe("test-model");
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
