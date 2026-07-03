import { describe, expect, test } from "bun:test";
import { chunkAudioSegments } from "./chunker";
import type { WhisperSegment } from "./whisper";

describe("Audio chunker — basic functionality", () => {
  test("returns empty array for empty segments", () => {
    expect(chunkAudioSegments([])).toEqual([]);
  });

  test("produces chunks with audio timestamps", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 5, text: "Birinci cümle.", confidence: 0.9 },
      { start: 5, end: 10, text: "İkinci cümle.", confidence: 0.85 },
    ];
    const chunks = chunkAudioSegments(segments);
    expect(chunks.length).toBeGreaterThanOrEqual(1);
    expect(chunks[0].audioStartSec).toBe(0);
    expect(chunks[0].audioEndSec).toBeGreaterThan(0);
    expect(chunks[0].text).toContain("cümle");
  });

  test("preserves segment text in chunks", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 3, text: "Duruşma başladı.", confidence: 0.9 },
      { start: 3, end: 6, text: "Tanık beyan veriyor.", confidence: 0.8 },
    ];
    const chunks = chunkAudioSegments(segments);
    const fullText = chunks.map((c) => c.text).join(" ");
    expect(fullText).toContain("Duruşma başladı");
    expect(fullText).toContain("Tanık beyan veriyor");
  });
});

describe("Audio chunker — token budget", () => {
  test("merges short segments into one chunk", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 2, text: "Kısa.", confidence: 0.9 },
      { start: 2, end: 4, text: "Kısa.", confidence: 0.9 },
      { start: 4, end: 6, text: "Kısa.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments, { targetTokens: 512 });
    expect(chunks.length).toBe(1);
  });

  test("splits when exceeding token budget", () => {
    const longText =
      "Bu çok uzun bir cümledir ve token sınırını aşacak şekilde uzatılmalıdır. ".repeat(20);
    const segments: WhisperSegment[] = [{ start: 0, end: 30, text: longText, confidence: 0.9 }];
    const chunks = chunkAudioSegments(segments, { targetTokens: 50 });
    expect(chunks.length).toBeGreaterThan(1);
  });

  test("chunk indices are sequential", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 5, text: "Birinci segment.", confidence: 0.9 },
      { start: 5, end: 10, text: "İkinci segment.", confidence: 0.9 },
      { start: 10, end: 15, text: "Üçüncü segment.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments);
    for (let i = 0; i < chunks.length; i++) {
      expect(chunks[i].chunkIndex).toBe(i);
    }
  });
});

describe("Audio chunker — confidence flags", () => {
  test("flags low-confidence segments", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 5, text: "Net konuşma.", confidence: 0.95 },
      { start: 5, end: 10, text: "Belirsiz konuşma.", confidence: 0.4 },
    ];
    const chunks = chunkAudioSegments(segments);
    const lowConfChunks = chunks.filter((c) => c.lowConfidence);
    expect(lowConfChunks.length).toBeGreaterThan(0);
  });

  test("does not flag high-confidence segments", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 5, text: "Net konuşma.", confidence: 0.95 },
      { start: 5, end: 10, text: "Yine net.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments);
    expect(chunks.every((c) => !c.lowConfidence)).toBe(true);
  });

  test("handles segments without confidence (no flag)", () => {
    const segments: WhisperSegment[] = [{ start: 0, end: 5, text: "Confidence yok." }];
    const chunks = chunkAudioSegments(segments);
    expect(chunks[0].lowConfidence).toBe(false);
  });
});

describe("Audio chunker — timestamp continuity", () => {
  test("first chunk starts at segment 0 start", () => {
    const segments: WhisperSegment[] = [
      { start: 1.5, end: 5, text: "Başlangıç.", confidence: 0.9 },
      { start: 5, end: 10, text: "Devam.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments);
    expect(chunks[0].audioStartSec).toBe(1.5);
  });

  test("last chunk ends at last segment end", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 5, text: "Başlangıç.", confidence: 0.9 },
      { start: 5, end: 12.3, text: "Son.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments);
    expect(chunks[chunks.length - 1].audioEndSec).toBe(12.3);
  });

  test("merged chunk spans multiple segments", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 2, text: "A.", confidence: 0.9 },
      { start: 2, end: 4, text: "B.", confidence: 0.9 },
      { start: 4, end: 6, text: "C.", confidence: 0.9 },
    ];
    const chunks = chunkAudioSegments(segments, { targetTokens: 512 });
    expect(chunks.length).toBe(1);
    expect(chunks[0].audioStartSec).toBe(0);
    expect(chunks[0].audioEndSec).toBe(6);
  });
});
