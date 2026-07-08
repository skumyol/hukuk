import type { RerankCandidate, RerankedChunk, RerankerProvider } from "../../ai/reranker";

// Ollama reranker provider — uses bge-reranker-v2-m3 via Ollama's /api/embed endpoint.
// The cross-encoder model returns a single-element embedding where embedding[0] is the
// relevance logit. Sigmoid normalization maps it to [0,1].
// Fully local — no data leaves the machine. Critical for KVKK compliance.
//
// Env: RERANKER_PROVIDER=ollama, RERANKER_MODEL=qllama/bge-reranker-v2-m3, OLLAMA_BASE_URL=http://localhost:11434

type OllamaRerankerOpts = {
  baseUrl?: string;
  model: string;
  fetchImpl?: typeof fetch;
};

function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

export class OllamaRerankerProvider implements RerankerProvider {
  id = "ollama-reranker";
  hosting = "local" as const;

  private readonly baseUrl: string;
  private readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(opts: OllamaRerankerOpts) {
    this.baseUrl = opts.baseUrl ?? "http://localhost:11434";
    this.model = opts.model;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async rerank(query: string, candidates: RerankCandidate[]): Promise<RerankedChunk[]> {
    if (candidates.length === 0) return [];

    try {
      const scored = await Promise.all(
        candidates.map(async (c) => {
          const res = await this.fetchImpl(`${this.baseUrl}/api/embed`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              model: this.model,
              input: `${query}\n${c.text}`,
            }),
          });

          if (!res.ok) {
            const body = await res.text().catch(() => "");
            throw new Error(`Ollama rerank failed (${res.status}): ${body}`);
          }

          const data = (await res.json()) as { embeddings: number[][] };
          const embedding = data.embeddings?.[0];

          if (!embedding || embedding.length === 0) {
            throw new Error("Ollama rerank returned no embedding");
          }

          // Cross-encoder: embedding[0] is the relevance logit
          const logit = embedding[0];
          const rerankScore = sigmoid(logit);

          return { ...c, rerankScore };
        }),
      );

      return scored.sort((a, b) => b.rerankScore - a.rerankScore);
    } catch (err) {
      // Graceful degradation: fall back to RRF score ordering
      console.warn(
        `[ollama-reranker] Ollama unavailable, falling back to RRF ordering: ${err instanceof Error ? err.message : String(err)}`,
      );
      return candidates
        .map((c) => ({ ...c, rerankScore: c.rrfScore }))
        .sort((a, b) => b.rerankScore - a.rerankScore);
    }
  }
}
