import type { EmbeddingProvider } from "../../documents/embedding";

// Ollama embedding provider — uses Ollama's native /api/embed endpoint.
// Works with any Ollama-pulled embedding model (e.g. batiai/qwen3-embedding:0.6b).
// Fully local — no data leaves the machine. Ideal for KVKK compliance and dev/test.

type OllamaEmbeddingOpts = {
  baseUrl?: string;
  model: string;
  dimension?: number;
};

export class OllamaEmbeddingProvider implements EmbeddingProvider {
  id = "ollama-embedding";
  modelVersion: string;
  dimension: number;

  private readonly baseUrl: string;

  constructor(opts: OllamaEmbeddingOpts) {
    this.baseUrl = opts.baseUrl ?? "http://localhost:11434";
    this.modelVersion = opts.model;
    this.dimension = opts.dimension ?? 1024;
  }

  async embed(texts: string[]): Promise<number[][]> {
    const results: number[][] = [];

    // Ollama /api/embed accepts a single input string per call
    for (const text of texts) {
      const res = await fetch(`${this.baseUrl}/api/embed`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: this.modelVersion, input: text }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        throw new Error(`Ollama embed failed (${res.status}): ${body}`);
      }

      const data = (await res.json()) as { embeddings: number[][] };
      const embedding = data.embeddings?.[0];

      if (!embedding) {
        throw new Error("Ollama embed returned no embeddings");
      }

      // Truncate or pad to desired dimension (MRL support)
      if (embedding.length >= this.dimension) {
        results.push(embedding.slice(0, this.dimension));
      } else {
        results.push([...embedding, ...new Array(this.dimension - embedding.length).fill(0)]);
      }
    }

    return results;
  }
}
