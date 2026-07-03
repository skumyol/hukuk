import OpenAI from "openai";
import type { VoiceProvider, VoiceResult, VoiceSegment } from "./types";

// OpenRouter voice provider — uses Voxtral model via OpenAI-compatible chat completions API
// Audio is sent as base64 input_audio in a chat completion message.

type OpenRouterVoiceOpts = {
  apiKey: string;
  baseURL?: string;
  model?: string;
  siteUrl?: string;
  siteTitle?: string;
};

export class OpenRouterVoiceProvider implements VoiceProvider {
  id = "openrouter-voice";
  hosting = "non_eu" as const;
  modelId: string;

  private readonly client: OpenAI;

  constructor(opts: OpenRouterVoiceOpts) {
    this.modelId = opts.model ?? "mistralai/voxtral-small-24b-2507";
    this.client = new OpenAI({
      apiKey: opts.apiKey,
      baseURL: opts.baseURL ?? "https://openrouter.ai/api/v1",
      defaultHeaders: {
        ...(opts.siteUrl ? { "HTTP-Referer": opts.siteUrl } : {}),
        ...(opts.siteTitle ? { "X-OpenRouter-Title": opts.siteTitle } : {}),
      },
    });
  }

  async transcribe(audio: Uint8Array, opts?: { language?: string }): Promise<VoiceResult> {
    const audioBase64 = Buffer.from(audio).toString("base64");

    const prompt = opts?.language
      ? `Transcribe this audio in ${opts.language}. Return the transcription text.`
      : "Transcribe this audio. Return the transcription text.";

    const completion = await this.client.chat.completions.create({
      model: this.modelId,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            {
              type: "input_audio",
              input_audio: { data: audioBase64, format: "wav" },
            },
          ],
        },
      ],
    });

    const text = completion.choices[0]?.message?.content ?? "";

    // Voxtral via chat completions returns plain text (no timestamps).
    // We wrap it as a single segment. If the model returns timestamped
    // segments in the future, we can parse them here.
    const segments: VoiceSegment[] = [];
    if (text.trim()) {
      // Try to parse timestamped segments [00:00.000 --> 00:05.200] text
      const timestampRegex = /\[(\d{2}:\d{2}\.\d{3})\s*-->\s*(\d{2}:\d{2}\.\d{3})\]\s*(.+)/g;
      let foundTimestamps = false;
      let match: RegExpExecArray | null = timestampRegex.exec(text);
      while (match !== null) {
        foundTimestamps = true;
        segments.push({
          start: parseTimestamp(match[1]),
          end: parseTimestamp(match[2]),
          text: match[3].trim(),
        });
        match = timestampRegex.exec(text);
      }

      if (!foundTimestamps) {
        segments.push({
          start: 0,
          end: 0, // unknown duration without model metadata
          text: text.trim(),
        });
      }
    }

    const lastEnd = segments[segments.length - 1]?.end ?? 0;

    return {
      segments,
      language: opts?.language ?? "tr",
      durationSec: lastEnd,
      modelId: this.modelId,
    };
  }
}

function parseTimestamp(ts: string): number {
  const [mm, ss] = ts.split(":");
  return Number(mm) * 60 + Number(ss);
}
