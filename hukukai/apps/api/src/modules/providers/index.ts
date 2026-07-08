// Centralized provider registry — reads env vars and exposes pre-configured provider instances.
// Env vars:
//   OCR_PROVIDER=stub|mistral|tesseract  (default: stub)
//   VOICE_PROVIDER=stub|openrouter        (default: stub)
//   LLM_PROVIDER=stub|openrouter          (default: stub)
//   MISTRAL_API_KEY=
//   OPENROUTER_API_KEY=
//   OCR_MODEL=mistral-ocr-latest
//   VOICE_MODEL=mistralai/voxtral-small-24b-2507
//   LLM_MODEL=meta-llama/llama-3.1-8b-instruct
//   EMBEDDING_PROVIDER=stub|openai|ollama (default: stub)
//   EMBEDDING_API_KEY=
//   EMBEDDING_MODEL=text-embedding-3-small
//   EMBEDDING_DIMENSION=1536
//   NER_PROVIDER=stub|ollama|openrouter  (default: stub)
//   NER_MODEL=llama3.1:8b (ollama) or meta-llama/llama-3.1-8b-instruct (openrouter)
//   OLLAMA_BASE_URL=http://localhost:11434
//   OPENROUTER_SITE_URL=http://localhost:3000
//   OPENROUTER_SITE_TITLE=HukukAI

import { type EmbeddingProvider, StubEmbeddingProvider } from "../documents/embedding";
import { type OcrProvider, StubOcrProvider, TesseractOcrProvider } from "../documents/ocr";
import { OllamaEmbeddingProvider } from "./embedding/ollama";
import { OpenAIEmbeddingProvider } from "./embedding/openai";
import { OllamaNerProvider } from "./ner/ollama";
import { OpenRouterNerProvider } from "./ner/openrouter";
import { StubNerProvider } from "./ner/stub";
import type { NerProvider } from "./ner/types";
import { OpenRouterLlmProvider } from "./llm/openrouter";
import { StubLlmProvider } from "./llm/stub";
import type { LlmProvider } from "./llm/types";
import { MistralOcrProvider } from "./ocr/mistral";
import { OpenRouterVoiceProvider } from "./voice/openrouter";
import { StubVoiceProvider } from "./voice/stub";
import type { VoiceProvider } from "./voice/types";
import { OllamaRerankerProvider } from "./reranker/ollama";
import { StubRerankerProvider, type RerankerProvider } from "../ai/reranker";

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

// --- Embedding ---

let embeddingProvider: EmbeddingProvider | null = null;

export function getEmbeddingProvider(): EmbeddingProvider {
  if (embeddingProvider) return embeddingProvider;

  const kind = process.env.EMBEDDING_PROVIDER ?? "stub";
  const apiKey = process.env.EMBEDDING_API_KEY ?? process.env.OPENROUTER_API_KEY;
  const model = process.env.EMBEDDING_MODEL;
  const dimension = process.env.EMBEDDING_DIMENSION
    ? Number.parseInt(process.env.EMBEDDING_DIMENSION, 10)
    : undefined;

  switch (kind) {
    case "openai":
      if (apiKey) {
        embeddingProvider = new OpenAIEmbeddingProvider({
          apiKey,
          model,
          dimension,
          baseURL: process.env.EMBEDDING_BASE_URL,
        });
      } else {
        console.warn(
          "[providers] EMBEDDING_PROVIDER=openai but no API key set, falling back to stub",
        );
        embeddingProvider = new StubEmbeddingProvider();
      }
      break;
    case "ollama": {
      const ollamaModel = model ?? "batiai/qwen3-embedding:0.6b";
      const ollamaBaseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
      embeddingProvider = new OllamaEmbeddingProvider({
        baseUrl: ollamaBaseUrl,
        model: ollamaModel,
        dimension: dimension ?? 1024,
      });
      console.info(
        `[providers] Embedding: Ollama (${ollamaModel}) at ${ollamaBaseUrl}, dim=${dimension ?? 1024}`,
      );
      break;
    }
    case "stub":
      embeddingProvider = new StubEmbeddingProvider();
      break;
    default:
      embeddingProvider = new StubEmbeddingProvider();
  }

  return embeddingProvider;
}

export function setEmbeddingProvider(p: EmbeddingProvider): void {
  embeddingProvider = p;
}

// --- NER (Named Entity Recognition) ---

let nerProvider: NerProvider | null = null;

export function getNerProvider(): NerProvider {
  if (nerProvider) return nerProvider;

  const kind = process.env.NER_PROVIDER ?? "stub";
  const model = process.env.NER_MODEL ?? "llama3.1:8b";
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";

  switch (kind) {
    case "openrouter": {
      const apiKey = process.env.OPENROUTER_API_KEY;
      const siteUrl = process.env.OPENROUTER_SITE_URL;
      const siteTitle = process.env.OPENROUTER_SITE_TITLE;
      if (apiKey) {
        nerProvider = new OpenRouterNerProvider({ apiKey, model, siteUrl, siteTitle });
        console.info(`[providers] NER: OpenRouter (${model})`);
      } else {
        console.warn("[providers] NER_PROVIDER=openrouter but OPENROUTER_API_KEY not set, falling back to stub");
        nerProvider = new StubNerProvider();
      }
      break;
    }
    case "ollama":
      nerProvider = new OllamaNerProvider({ baseUrl: ollamaBaseUrl, model });
      console.info(
        `[providers] NER: Ollama (${model}) at ${ollamaBaseUrl}`,
      );
      break;
    case "stub":
      nerProvider = new StubNerProvider();
      break;
    default:
      nerProvider = new StubNerProvider();
  }

  return nerProvider;
}

export function setNerProvider(p: NerProvider): void {
  nerProvider = p;
}

export function isNerAvailable(): boolean {
  const kind = process.env.NER_PROVIDER ?? "stub";
  return kind !== "stub";
}

// --- Reranker ---

let rerankerProvider: RerankerProvider | null = null;

export function getRerankerProvider(): RerankerProvider {
  if (rerankerProvider) return rerankerProvider;

  const kind = process.env.RERANKER_PROVIDER ?? "stub";
  const model = process.env.RERANKER_MODEL ?? "qllama/bge-reranker-v2-m3";
  const ollamaBaseUrl = process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";

  switch (kind) {
    case "ollama":
      rerankerProvider = new OllamaRerankerProvider({ baseUrl: ollamaBaseUrl, model });
      console.info(
        `[providers] Reranker: Ollama (${model}) at ${ollamaBaseUrl}`,
      );
      break;
    case "stub":
      rerankerProvider = new StubRerankerProvider();
      break;
    default:
      rerankerProvider = new StubRerankerProvider();
  }

  return rerankerProvider;
}

export function setRerankerProvider(p: RerankerProvider | null): void {
  rerankerProvider = p;
}
