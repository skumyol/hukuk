import OpenAI from "openai";
import type { EmbeddingProvider } from "../../documents/embedding";

// OpenAI-compatible embedding provider.
// Works with OpenAI directly or any OpenAI-compatible endpoint (OpenRouter, local Ollama, etc.).

type OpenAIEmbeddingOpts = {
  apiKey: string;
  baseURL?: string;
  model?: string;
  dimension?: number;
};

export class OpenAIEmbeddingProvider implements EmbeddingProvider {
  id = "openai-embedding";
  modelVersion: string;
  dimension: number;

  private readonly client: OpenAI;

  constructor(opts: OpenAIEmbeddingOpts) {
    this.modelVersion = opts.model ?? "text-embedding-3-small";
    this.dimension = opts.dimension ?? 1536;
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseURL,
    });
  }

  async embed(texts: string[]): Promise<number[][]> {
    const response = await this.client.embeddings.create({
      model: this.modelVersion,
      input: texts,
      dimensions: this.dimension,
    });

    return response.data.map((item) => item.embedding);
  }
}
