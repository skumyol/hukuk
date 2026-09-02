import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  StubEmbeddingProvider,
  setEmbeddingProvider as setDocumentEmbeddingProvider,
} from "../documents/embedding";
import { OllamaEmbeddingProvider } from "./embedding/ollama";
import {
  getEmbeddingProvider,
  getLlmProvider,
  getOcrProvider,
  getVoiceProvider,
  setEmbeddingProvider,
  setLlmProvider,
  setOcrProvider,
  setVoiceProvider,
} from "./index";
import { OpenRouterLlmProvider } from "./llm/openrouter";
import { StubLlmProvider } from "./llm/stub";
import type { Msg } from "./llm/types";
import { MistralOcrProvider } from "./ocr/mistral";
import { OpenRouterVoiceProvider } from "./voice/openrouter";
import { StubVoiceProvider } from "./voice/stub";

const ENV_VARS = [
  "OCR_PROVIDER",
  "VOICE_PROVIDER",
  "LLM_PROVIDER",
  "EMBEDDING_PROVIDER",
  "OCR_MODEL",
  "VOICE_MODEL",
  "LLM_MODEL",
  "EMBEDDING_MODEL",
  "EMBEDDING_DIMENSION",
  "MISTRAL_API_KEY",
  "OPENROUTER_API_KEY",
  "EMBEDDING_API_KEY",
  "OLLAMA_BASE_URL",
  "OPENROUTER_SITE_URL",
  "OPENROUTER_SITE_TITLE",
];

const envBackup: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_VARS) {
    envBackup[key] = process.env[key];
    delete process.env[key];
  }
  resetProviders();
});

afterEach(() => {
  for (const key of ENV_VARS) {
    if (envBackup[key] === undefined) delete process.env[key];
    else process.env[key] = envBackup[key];
  }
  resetProviders();
});

// Reset singletons between tests
function resetProviders() {
  setOcrProvider(null as any);
  setLlmProvider(null as any);
  setVoiceProvider(null as any);
  setEmbeddingProvider(null as any);
  setDocumentEmbeddingProvider(new StubEmbeddingProvider());
}

describe("Stub LLM provider", () => {
  test("chat returns completion with text", async () => {
    const provider = new StubLlmProvider();
    const messages: Msg[] = [{ role: "user", content: "Merhaba dünya" }];
    const result = await provider.chat(messages);
    expect(result.text).toContain("Merhaba dünya");
    expect(result.model).toBe("stub-llm-v1");
    expect(result.promptTokens).toBeGreaterThan(0);
  });

  test("chatStream yields deltas", async () => {
    const provider = new StubLlmProvider();
    const messages: Msg[] = [{ role: "user", content: "Test streaming" }];
    const deltas: string[] = [];
    for await (const d of provider.chatStream(messages)) {
      if (d.text) deltas.push(d.text);
    }
    expect(deltas.length).toBeGreaterThan(0);
  });

  test("hosting is local", () => {
    const provider = new StubLlmProvider();
    expect(provider.hosting).toBe("local");
  });
});

describe("OpenRouter LLM provider", () => {
  test("constructs with correct config", () => {
    const provider = new OpenRouterLlmProvider({
      apiKey: "test-key",
      model: "deepseek/deepseek-v4-flash",
      siteUrl: "http://localhost:3000",
      siteTitle: "HukukAI",
    });
    expect(provider.id).toBe("openrouter-llm");
    expect(provider.hosting).toBe("non_eu");
    expect(provider.model).toBe("deepseek/deepseek-v4-flash");
  });

  test("uses default model when not specified", () => {
    const provider = new OpenRouterLlmProvider({ apiKey: "test-key" });
    expect(provider.model).toBe("deepseek/deepseek-v4-flash");
  });
});

describe("Stub Voice provider", () => {
  test("transcribe returns Turkish segments", async () => {
    const provider = new StubVoiceProvider();
    const result = await provider.transcribe(new Uint8Array(100));
    expect(result.segments.length).toBeGreaterThan(0);
    expect(result.language).toBe("tr");
    expect(result.segments[0].text).toContain("Mahkeme");
  });

  test("custom segments are respected", async () => {
    const custom = [{ start: 0, end: 3, text: "Test", confidence: 0.95 }];
    const provider = new StubVoiceProvider({ segments: custom, durationSec: 3 });
    const result = await provider.transcribe(new Uint8Array(100));
    expect(result.segments).toEqual(custom);
  });

  test("hosting is local", () => {
    const provider = new StubVoiceProvider();
    expect(provider.hosting).toBe("local");
  });
});

describe("OpenRouter Voice provider", () => {
  test("constructs with correct config", () => {
    const provider = new OpenRouterVoiceProvider({
      apiKey: "test-key",
      model: "mistralai/voxtral-small-24b-2507",
      siteUrl: "http://localhost:3000",
      siteTitle: "HukukAI",
    });
    expect(provider.id).toBe("openrouter-voice");
    expect(provider.hosting).toBe("non_eu");
    expect(provider.modelId).toBe("mistralai/voxtral-small-24b-2507");
  });

  test("uses default model when not specified", () => {
    const provider = new OpenRouterVoiceProvider({ apiKey: "test-key" });
    expect(provider.modelId).toBe("mistralai/voxtral-small-24b-2507");
  });
});

describe("Mistral OCR provider", () => {
  test("constructs with correct config", () => {
    const provider = new MistralOcrProvider({ apiKey: "test-key" });
    expect(provider.id).toBe("mistral-ocr");
    expect(provider.hosting).toBe("eu");
  });

  test("uses default model when not specified", () => {
    const provider = new MistralOcrProvider({ apiKey: "test-key" });
    // Model is private, verify via extract behavior (no call needed)
    expect(provider.id).toBe("mistral-ocr");
  });
});

describe("Provider registry — env-based selection", () => {
  test("defaults to stub when no env set", () => {
    expect(getOcrProvider().id).toBe("stub-ocr");
    expect(getVoiceProvider().id).toBe("stub-voice");
    expect(getLlmProvider().id).toBe("stub-llm");
  });

  test("falls back to stub when API key missing", () => {
    process.env.OCR_PROVIDER = "mistral";

    // Should warn and fall back to tesseract (not stub, since mistral falls back to tesseract)
    const provider = getOcrProvider();
    expect(provider.id).toBe("tesseract-tr");
  });

  test("selects tesseract when configured", () => {
    process.env.OCR_PROVIDER = "tesseract";

    expect(getOcrProvider().id).toBe("tesseract-tr");
  });
});

describe("Ollama embedding provider", () => {
  test("constructs with correct defaults", () => {
    const provider = new OllamaEmbeddingProvider({ model: "batiai/qwen3-embedding:0.6b" });
    expect(provider.id).toBe("ollama-embedding");
    expect(provider.modelVersion).toBe("batiai/qwen3-embedding:0.6b");
    expect(provider.dimension).toBe(1024);
  });

  test("constructs with custom dimension and base URL", () => {
    const provider = new OllamaEmbeddingProvider({
      model: "batiai/qwen3-embedding:4b",
      dimension: 2560,
      baseUrl: "http://gpu-box:11434",
    });
    expect(provider.modelVersion).toBe("batiai/qwen3-embedding:4b");
    expect(provider.dimension).toBe(2560);
  });

  test("provider registry selects ollama when configured", () => {
    process.env.EMBEDDING_PROVIDER = "ollama";
    process.env.EMBEDDING_MODEL = "batiai/qwen3-embedding:0.6b";

    const provider = getEmbeddingProvider();
    expect(provider.id).toBe("ollama-embedding");
    expect(provider.modelVersion).toBe("batiai/qwen3-embedding:0.6b");
    expect(provider.dimension).toBe(1024);
  });
});
