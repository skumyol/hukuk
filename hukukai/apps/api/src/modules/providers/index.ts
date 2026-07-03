// Centralized provider registry — reads env vars and exposes pre-configured provider instances.
// Env vars:
//   OCR_PROVIDER=stub|mistral|tesseract  (default: stub)
//   VOICE_PROVIDER=stub|openrouter        (default: stub)
//   LLM_PROVIDER=stub|openrouter          (default: stub)
//   MISTRAL_API_KEY=
//   OPENROUTER_API_KEY=
//   OCR_MODEL=mistral-ocr-latest
//   VOICE_MODEL=mistralai/voxtral-small-24b-2507
//   LLM_MODEL=deepseek/deepseek-v4-flash
//   OPENROUTER_SITE_URL=http://localhost:3000
//   OPENROUTER_SITE_TITLE=HukukAI

import { type OcrProvider, StubOcrProvider, TesseractOcrProvider } from "../documents/ocr";
import { OpenRouterLlmProvider } from "./llm/openrouter";
import { StubLlmProvider } from "./llm/stub";
import type { LlmProvider } from "./llm/types";
import { MistralOcrProvider } from "./ocr/mistral";
import { OpenRouterVoiceProvider } from "./voice/openrouter";
import { StubVoiceProvider } from "./voice/stub";
import type { VoiceProvider } from "./voice/types";

// --- OCR ---

let ocrProvider: OcrProvider | null = null;

export function getOcrProvider(): OcrProvider {
  if (ocrProvider) return ocrProvider;

  const kind = process.env.OCR_PROVIDER ?? "stub";
  const apiKey = process.env.MISTRAL_API_KEY;
  const model = process.env.OCR_MODEL;

  switch (kind) {
    case "mistral":
      if (apiKey) {
        ocrProvider = new MistralOcrProvider({ apiKey, model });
      } else {
        console.warn(
          "[providers] OCR_PROVIDER=mistral but MISTRAL_API_KEY not set, falling back to tesseract",
        );
        ocrProvider = new TesseractOcrProvider();
      }
      break;
    case "tesseract":
      ocrProvider = new TesseractOcrProvider();
      break;
    case "stub":
      ocrProvider = new StubOcrProvider();
      break;
    default:
      ocrProvider = new StubOcrProvider();
  }

  return ocrProvider;
}

export function setOcrProvider(p: OcrProvider): void {
  ocrProvider = p;
}

// --- Voice ---

let voiceProvider: VoiceProvider | null = null;

export function getVoiceProvider(): VoiceProvider {
  if (voiceProvider) return voiceProvider;

  const kind = process.env.VOICE_PROVIDER ?? "stub";
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.VOICE_MODEL;
  const siteUrl = process.env.OPENROUTER_SITE_URL;
  const siteTitle = process.env.OPENROUTER_SITE_TITLE;

  switch (kind) {
    case "openrouter":
      if (apiKey) {
        voiceProvider = new OpenRouterVoiceProvider({ apiKey, model, siteUrl, siteTitle });
      } else {
        console.warn(
          "[providers] VOICE_PROVIDER=openrouter but OPENROUTER_API_KEY not set, falling back to stub",
        );
        voiceProvider = new StubVoiceProvider();
      }
      break;
    case "stub":
      voiceProvider = new StubVoiceProvider();
      break;
    default:
      voiceProvider = new StubVoiceProvider();
  }

  return voiceProvider;
}

export function setVoiceProvider(p: VoiceProvider): void {
  voiceProvider = p;
}

// --- LLM ---

let llmProvider: LlmProvider | null = null;

export function getLlmProvider(): LlmProvider {
  if (llmProvider) return llmProvider;

  const kind = process.env.LLM_PROVIDER ?? "stub";
  const apiKey = process.env.OPENROUTER_API_KEY;
  const model = process.env.LLM_MODEL;
  const siteUrl = process.env.OPENROUTER_SITE_URL;
  const siteTitle = process.env.OPENROUTER_SITE_TITLE;

  switch (kind) {
    case "openrouter":
      if (apiKey) {
        llmProvider = new OpenRouterLlmProvider({ apiKey, model, siteUrl, siteTitle });
      } else {
        console.warn(
          "[providers] LLM_PROVIDER=openrouter but OPENROUTER_API_KEY not set, falling back to stub",
        );
        llmProvider = new StubLlmProvider();
      }
      break;
    case "stub":
      llmProvider = new StubLlmProvider();
      break;
    default:
      llmProvider = new StubLlmProvider();
  }

  return llmProvider;
}

export function setLlmProvider(p: LlmProvider): void {
  llmProvider = p;
}
