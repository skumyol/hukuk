import type { VoiceProvider, VoiceResult, VoiceSegment } from "./types";

// Stub voice provider for tests / dev fallback
export class StubVoiceProvider implements VoiceProvider {
  id = "stub-voice";
  hosting = "local" as const;
  modelId = "stub-voice-tr";

  constructor(
    private opts: {
      segments?: VoiceSegment[];
      language?: string;
      durationSec?: number;
    } = {},
  ) {}

  async transcribe(_audio?: Uint8Array): Promise<VoiceResult> {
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
