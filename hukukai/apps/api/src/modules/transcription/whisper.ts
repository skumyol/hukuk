// SPEC-015 §3-4 — Whisper-based audio transcription adapter
// Self-hosted/local by default (KVKK-safe). Cloud endpoint is opt-in
// gated by ADR-005 region rules + processing/transfer basis.

export type WhisperSegment = {
  start: number; // seconds
  end: number; // seconds
  text: string;
  confidence?: number; // 0.0 - 1.0 (some models don't provide this)
};

export type WhisperResult = {
  segments: WhisperSegment[];
  language: string;
  durationSec: number;
  modelId: string;
};

export type WhisperModelSize = "base" | "small" | "medium" | "large-v3";

export interface WhisperProvider {
  modelId: string;
  modelSize: WhisperModelSize;
  transcribe(
    audio: Uint8Array,
    opts?: { language?: string; wordTimestamps?: boolean },
  ): Promise<WhisperResult>;
}

// --- Stub provider for tests / dev ---
// Production would shell out to whisper CLI or use whisper.cpp bindings:
// whisper --model ggml-large-v3.bin --language tr --output-json
export class StubWhisperProvider implements WhisperProvider {
  modelId = "stub-whisper-tr";
  modelSize: WhisperModelSize = "base";

  constructor(
    private opts: {
      segments?: WhisperSegment[];
      language?: string;
      durationSec?: number;
    } = {},
  ) {}

  async transcribe(): Promise<WhisperResult> {
    const segments = this.opts.segments ?? [
      {
        start: 0,
        end: 5.2,
        text: "Sayın Mahkeme, davacı tarafın talebini arz ediyorum.",
        confidence: 0.92,
      },
      {
        start: 5.2,
        end: 12.8,
        text: "Davalı taraf ise borcu kabul etmemekte ve itirazlarını sürdürmektedir.",
        confidence: 0.88,
      },
      {
        start: 12.8,
        end: 20.1,
        text: "Delillerimiz arasında banka dekontları ve tanık beyanları bulunmaktadır.",
        confidence: 0.85,
      },
    ];

    return {
      segments,
      language: this.opts.language ?? "tr",
      durationSec: this.opts.durationSec ?? segments[segments.length - 1]?.end ?? 0,
      modelId: this.modelId,
    };
  }
}

// --- Low-confidence segment detection (SPEC-015 §4, SPEC-005 §4b) ---

export const TRANSCRIPTION_MIN_CONFIDENCE = 0.7;

export function isLowConfidenceSegment(confidence: number | undefined): boolean {
  if (confidence === undefined) return false;
  return confidence < TRANSCRIPTION_MIN_CONFIDENCE;
}

export function aggregateTranscriptionConfidence(segments: WhisperSegment[]): number | undefined {
  const withConf = segments.filter((s) => s.confidence !== undefined);
  if (withConf.length === 0) return undefined;
  const sum = withConf.reduce((acc, s) => acc + (s.confidence ?? 0), 0);
  return Number((sum / withConf.length).toFixed(3));
}

export function shouldFlagTranscriptionNeedsReview(segments: WhisperSegment[]): boolean {
  const withConf = segments.filter((s) => s.confidence !== undefined);
  if (withConf.length === 0) return false;
  const lowCount = withConf.filter((s) => isLowConfidenceSegment(s.confidence)).length;
  return lowCount / withConf.length >= 0.5;
}

// --- Singleton ---
// Delegates to the centralized voice provider registry (modules/providers).
// setWhisperProvider is kept for test overrides.

let provider: WhisperProvider | null = null;

export function getWhisperProvider(): WhisperProvider {
  if (provider) return provider;
  // Lazy import to avoid circular dependency at module load time
  const { getVoiceProvider } = require("../providers");
  return getVoiceProvider() as WhisperProvider;
}

export function setWhisperProvider(p: WhisperProvider): void {
  provider = p;
}
