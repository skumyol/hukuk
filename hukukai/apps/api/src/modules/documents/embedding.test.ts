import { describe, expect, test } from "bun:test";
import { StubEmbeddingProvider, vectorToPg } from "./embedding";

describe("Embedding adapter — StubEmbeddingProvider", () => {
  test("returns vectors with correct dimension", async () => {
    const provider = new StubEmbeddingProvider();
    const vectors = await provider.embed(["hello world", "test text"]);
    expect(vectors).toHaveLength(2);
    expect(vectors[0]).toHaveLength(provider.dimension);
    expect(vectors[1]).toHaveLength(provider.dimension);
  });

  test("is deterministic — same input → same output", async () => {
    const provider = new StubEmbeddingProvider();
    const [a] = await provider.embed(["same text"]);
    const [b] = await provider.embed(["same text"]);
    expect(a).toEqual(b);
  });

  test("different inputs → different outputs", async () => {
    const provider = new StubEmbeddingProvider();
    const [a] = await provider.embed(["hello world"]);
    const [b] = await provider.embed(["different text"]);
    expect(a).not.toEqual(b);
  });

  test("vectors are normalized to unit length", async () => {
    const provider = new StubEmbeddingProvider();
    const [vec] = await provider.embed(["some meaningful text for embedding"]);
    const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
    expect(norm).toBeCloseTo(1.0, 4);
  });

  test("records model version", () => {
    const provider = new StubEmbeddingProvider();
    expect(provider.modelVersion).toBe("stub-v1-1024");
    expect(provider.id).toBe("stub-embedding");
  });
});

describe("Embedding adapter — vectorToPg", () => {
  test("formats vector as pgvector string", () => {
    const vec = [0.1, 0.2, 0.3];
    expect(vectorToPg(vec)).toBe("[0.100000,0.200000,0.300000]");
  });

  test("handles single element", () => {
    expect(vectorToPg([1])).toBe("[1.000000]");
  });

  test("handles empty vector", () => {
    expect(vectorToPg([])).toBe("[]");
  });
});
