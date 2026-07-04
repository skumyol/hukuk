// SPEC-005 §7 — Embedding adapter interface
// One embedding model, recorded as embedding_model_version on each chunk.
// The adapter is swappable: production uses a real model (e.g. text-embedding-3-large),
// dev/test uses a deterministic stub.

export interface EmbeddingProvider {
  id: string;
  modelVersion: string;
  dimension: number;
  embed(texts: string[]): Promise<number[][]>;
}

// --- Stub provider (dev/test) ---
// Generates deterministic vectors from text hash — not semantically meaningful
// but sufficient for testing the pipeline end-to-end.

export class StubEmbeddingProvider implements EmbeddingProvider {
  id = "stub-embedding";
  modelVersion = "stub-v1-1024";
  dimension = 1024;

  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((text) => this.embedOne(text));
  }

  private embedOne(text: string): number[] {
    const vec = new Array(this.dimension).fill(0);
    // Simple hash-based deterministic embedding
    for (let i = 0; i < text.length; i++) {
      const charCode = text.charCodeAt(i);
      vec[i % this.dimension] += (charCode % 100) / 100;
    }
    // Normalize to unit length
    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
    if (norm > 0) {
      for (let i = 0; i < vec.length; i++) {
        vec[i] = vec[i] / norm;
      }
    }
    return vec;
  }
}

// --- Singleton ---

let provider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (provider) return provider;
  try {
    // Delegate to centralized registry (env-based selection)
    const { getEmbeddingProvider: getFromRegistry } = require("../providers");
    provider = getFromRegistry() as EmbeddingProvider;
  } catch {
    // Fallback if providers module not available (e.g. circular dep in tests)
    provider = new StubEmbeddingProvider();
  }
  return provider;
}

export function setEmbeddingProvider(p: EmbeddingProvider): void {
  provider = p;
}

// --- Vector serialization for pgvector ---
// pgvector accepts "[0.1,0.2,...]" format

export function vectorToPg(vec: number[]): string {
  return `[${vec.map((v) => v.toFixed(6)).join(",")}]`;
}
