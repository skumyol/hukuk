import { describe, expect, test } from "bun:test";
import { chunkText } from "./chunker";

describe("Document chunker — basic", () => {
  test("returns empty for empty text", () => {
    expect(chunkText("")).toEqual([]);
    expect(chunkText("   ")).toEqual([]);
  });

  test("returns single chunk for short text", () => {
    const text = "Bu kısa bir metindir.";
    const chunks = chunkText(text);
    expect(chunks).toHaveLength(1);
    expect(chunks[0].chunkIndex).toBe(0);
    expect(chunks[0].text).toBe("Bu kısa bir metindir.");
    expect(chunks[0].tokenCount).toBeGreaterThan(0);
  });

  test("assigns sequential chunk indices", () => {
    const text = "Madde 1 - Giriş hükmü. ".repeat(100);
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThan(1);
    for (let i = 0; i < chunks.length; i++) {
      expect(chunks[i].chunkIndex).toBe(i);
    }
  });
});

describe("Document chunker — legal structure", () => {
  test("splits on Madde markers", () => {
    const text =
      "Madde 1 - Bu birinci maddedir ve açıklama içerir.\nMadde 2 - Bu ikinci maddedir ve farklı hükümler taşır.";
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
    expect(chunks[0].text).toContain("Madde 1");
    expect(chunks[1].text).toContain("Madde 2");
  });

  test("splits on Bölüm markers", () => {
    const text =
      "Bölüm 1\nGenel hükümler burada yer alır.\nBölüm 2\nÖzel hükümler burada yer alır.";
    const chunks = chunkText(text);
    expect(chunks.length).toBeGreaterThanOrEqual(2);
  });

  test("preserves structure marker in chunk", () => {
    const text = "Önsöz metni burada.\nMadde 1 - Hüküm.\nMadde 2 - Diğer hüküm.";
    const chunks = chunkText(text);
    const maddeChunk = chunks.find((c) => c.text.includes("Madde 1"));
    expect(maddeChunk).toBeDefined();
    // The chunk should contain the Madde 1 marker (may have overlap prefix)
    expect(maddeChunk?.text).toContain("Madde 1");
  });
});

describe("Document chunker — token budget", () => {
  test("chunks stay within target token budget (approximately)", () => {
    const words = Array.from({ length: 500 }, (_, i) => `kelime${i}`);
    const text = words.join(" ");
    const chunks = chunkText(text, { targetTokens: 100, overlapTokens: 0 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      // Allow some overflow for sentence boundaries
      expect(chunk.tokenCount).toBeLessThan(150);
    }
  });

  test("merges tiny chunks with neighbors", () => {
    const text = `Madde 1\nkısa.\nMadde 2\nUzun açıklama ${"kelime ".repeat(50)}`;
    const chunks = chunkText(text, { targetTokens: 512, overlapTokens: 0 });
    // The tiny "kısa." chunk should be merged
    expect(chunks.some((c) => c.text.includes("kısa") && c.text.includes("Madde 1"))).toBe(true);
  });
});

describe("Document chunker — overlap", () => {
  test("overlap prepends words from previous chunk", () => {
    const words = Array.from({ length: 200 }, (_, i) => `kelime${i}`);
    const text = words.join(" ");
    const chunks = chunkText(text, { targetTokens: 50, overlapTokens: 20 });
    expect(chunks.length).toBeGreaterThan(1);
    // Second chunk should contain some words from the end of the first chunk
    const firstChunkWords = chunks[0].text.split(/\s+/);
    const overlapWords = firstChunkWords.slice(-16); // ~20 tokens / 1.3
    for (const word of overlapWords.slice(-5)) {
      expect(chunks[1].text).toContain(word);
    }
  });

  test("no overlap when overlapTokens is 0", () => {
    const words = Array.from({ length: 200 }, (_, i) => `kelime${i}`);
    const text = words.join(" ");
    const chunks = chunkText(text, { targetTokens: 50, overlapTokens: 0 });
    // First word of second chunk should not be from the first chunk
    const firstChunkLastWord = chunks[0].text.split(/\s+/).pop();
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    expect(chunks[1].text.startsWith(firstChunkLastWord!)).toBe(false);
  });
});

describe("Document chunker — page tracking", () => {
  test("passes through fallback page number", () => {
    const chunks = chunkText("Kısa metin.", { page: 3 });
    expect(chunks[0].page).toBe(3);
  });

  test("extracts [Page N] annotation", () => {
    const text = "Bir metin [Page 5] devamı";
    const chunks = chunkText(text);
    expect(chunks[0].page).toBe(5);
  });
});
