import { describe, expect, test } from "bun:test";
import {
  aggregateTranscriptionConfidence,
  isLowConfidenceSegment,
  StubWhisperProvider,
  shouldFlagTranscriptionNeedsReview,
  TRANSCRIPTION_MIN_CONFIDENCE,
  type WhisperSegment,
} from "./whisper";

describe("Whisper adapter — StubWhisperProvider", () => {
  test("returns Turkish segments with timestamps", async () => {
    const provider = new StubWhisperProvider();
    const result = await provider.transcribe();
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.language).toBe("tr");
    expect(result.segments[0].start).toBe(0);
    expect(result.segments[0].end).toBeGreaterThan(0);
    expect(result.segments[0].text).toContain("Mahkeme");
  });

  test("duration matches last segment end", async () => {
    const provider = new StubWhisperProvider();
    const result = await provider.transcribe();
    const lastEnd = result.segments[result.segments.length - 1].end;
    expect(result.durationSec).toBe(lastEnd);
  });

  test("custom segments are respected", async () => {
    const custom: WhisperSegment[] = [{ start: 0, end: 3, text: "Test segment", confidence: 0.95 }];
    const provider = new StubWhisperProvider({ segments: custom, durationSec: 3 });
    const result = await provider.transcribe();
    expect(result.segments).toEqual(custom);
    expect(result.durationSec).toBe(3);
  });

  test("modelId and modelSize are set", () => {
    const provider = new StubWhisperProvider();
    expect(provider.modelId).toBe("stub-whisper-tr");
    expect(provider.modelSize).toBe("base");
  });
});

describe("Transcription quality floor", () => {
  test("isLowConfidenceSegment returns true below threshold", () => {
    expect(isLowConfidenceSegment(0.5)).toBe(true);
    expect(isLowConfidenceSegment(0.69)).toBe(true);
  });

  test("isLowConfidenceSegment returns false at or above threshold", () => {
    expect(isLowConfidenceSegment(0.7)).toBe(false);
    expect(isLowConfidenceSegment(0.9)).toBe(false);
  });

  test("isLowConfidenceSegment returns false for undefined confidence", () => {
    expect(isLowConfidenceSegment(undefined)).toBe(false);
  });

  test("TRANSCRIPTION_MIN_CONFIDENCE is 0.7", () => {
    expect(TRANSCRIPTION_MIN_CONFIDENCE).toBe(0.7);
  });

  test("aggregateTranscriptionConfidence averages segment confidences", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 1, text: "a", confidence: 0.8 },
      { start: 1, end: 2, text: "b", confidence: 0.6 },
    ];
    expect(aggregateTranscriptionConfidence(segments)).toBe(0.7);
  });

  test("aggregateTranscriptionConfidence ignores segments without confidence", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 1, text: "a", confidence: 0.8 },
      { start: 1, end: 2, text: "b" },
    ];
    expect(aggregateTranscriptionConfidence(segments)).toBe(0.8);
  });

  test("aggregateTranscriptionConfidence returns undefined when no confidences", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 1, text: "a" },
      { start: 1, end: 2, text: "b" },
    ];
    expect(aggregateTranscriptionConfidence(segments)).toBeUndefined();
  });

  test("shouldFlagTranscriptionNeedsReview returns true when majority low", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 1, text: "a", confidence: 0.5 },
      { start: 1, end: 2, text: "b", confidence: 0.4 },
      { start: 2, end: 3, text: "c", confidence: 0.9 },
    ];
    expect(shouldFlagTranscriptionNeedsReview(segments)).toBe(true);
  });

  test("shouldFlagTranscriptionNeedsReview returns false when minority low", () => {
    const segments: WhisperSegment[] = [
      { start: 0, end: 1, text: "a", confidence: 0.9 },
      { start: 1, end: 2, text: "b", confidence: 0.8 },
      { start: 2, end: 3, text: "c", confidence: 0.5 },
    ];
    expect(shouldFlagTranscriptionNeedsReview(segments)).toBe(false);
  });

  test("shouldFlagTranscriptionNeedsReview returns false when no confidences", () => {
    const segments: WhisperSegment[] = [{ start: 0, end: 1, text: "a" }];
    expect(shouldFlagTranscriptionNeedsReview(segments)).toBe(false);
  });
});
