// SPEC-015 — Voice provider interface (superset of WhisperProvider)
// Supports multiple backends: OpenRouter (Voxtral), self-hosted Whisper, stub.

export type VoiceSegment = {
  start: number; // seconds
  end: number; // seconds
  text: string;
  confidence?: number; // 0.0 - 1.0
};

export type VoiceResult = {
  segments: VoiceSegment[];
  language: string;
  durationSec: number;
  modelId: string;
};

export type VoiceHosting = "eu" | "non_eu" | "local";

export interface VoiceProvider {
  id: string;
  hosting: VoiceHosting;
  modelId: string;
  transcribe(
    audio: Uint8Array,
    opts?: { language?: string; wordTimestamps?: boolean },
  ): Promise<VoiceResult>;
}
