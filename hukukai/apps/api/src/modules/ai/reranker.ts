// SPEC-004 §5 — Multilingual cross-encoder reranker adapter
// The reranker is an adapter (like the LLM/OCR), self-hostable for KVKK.
// Private chunks are reranked in-house, never sent to a public reranking API unmasked.

export type RerankCandidate = {
  chunkId: string;
  documentId: string;
  page?: number;
  text: string;
  source: "tenant" | "public";
  rrfScore: number;
};

export type RerankedChunk = RerankCandidate & {
  rerankScore: number;
};

export interface RerankerProvider {
  id: string;
  hosting: "eu" | "non_eu" | "local";
  rerank(query: string, candidates: RerankCandidate[]): Promise<RerankedChunk[]>;
}

// --- Stub reranker (dev/test) ---
// Deterministic scoring based on lexical overlap — not semantically meaningful
// but sufficient for testing the pipeline end-to-end.

export class StubRerankerProvider implements RerankerProvider {
  id = "stub-reranker";
  hosting = "local" as const;

  async rerank(query: string, candidates: RerankCandidate[]): Promise<RerankedChunk[]> {
    const queryTokens = new Set(
      query
        .toLowerCase()
        .split(/\s+/)
        .filter((t) => t.length > 2),
    );

    const scored = candidates.map((c) => {
      const textTokens = c.text.toLowerCase().split(/\s+/);
      const overlap = textTokens.filter((t) => queryTokens.has(t)).length;
      const score = overlap / Math.max(textTokens.length, 1);
      return { ...c, rerankScore: score };
    });

    return scored.sort((a, b) => b.rerankScore - a.rerankScore);
  }
}

// --- Singleton ---

let rerankerProvider: RerankerProvider | null = null;

export function getRerankerProvider(): RerankerProvider {
  if (rerankerProvider) return rerankerProvider;
  try {
    // Delegate to centralized registry (env-based selection)
    const { getRerankerProvider: getFromRegistry } = require("../providers");
    rerankerProvider = getFromRegistry() as RerankerProvider;
  } catch {
    // Fallback if providers module not available (e.g. circular dep in tests)
    rerankerProvider = new StubRerankerProvider();
  }
  return rerankerProvider;
}

export function setRerankerProvider(p: RerankerProvider | null): void {
  rerankerProvider = p;
}
