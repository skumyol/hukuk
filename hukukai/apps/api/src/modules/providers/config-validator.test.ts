import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { logProductionConfigReport, validateProductionConfig } from "./config-validator";

const ENV_VARS = [
  "KVKK_MODE",
  "PRODUCTION_MODE",
  "OCR_PROVIDER",
  "VOICE_PROVIDER",
  "LLM_PROVIDER",
  "EMBEDDING_PROVIDER",
  "NER_PROVIDER",
  "RERANKER_PROVIDER",
  "MISTRAL_API_KEY",
  "OPENROUTER_API_KEY",
  "EMBEDDING_API_KEY",
  "OLLAMA_BASE_URL",
];

const envBackup: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_VARS) {
    envBackup[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_VARS) {
    if (envBackup[key] === undefined) delete process.env[key];
    else process.env[key] = envBackup[key];
  }
});

describe("production config validator", () => {
  test("defaults to Mode 1 with all stubs", () => {
    const report = validateProductionConfig();
    expect(report.mode).toBe("mode1_dev");
    expect(report.providers.every((p) => p.status === "stub")).toBe(true);
    expect(report.blockingIssues).toHaveLength(0);
  });

  test("reports missing API key for non-stub provider", () => {
    process.env.LLM_PROVIDER = "openrouter";
    const report = validateProductionConfig();
    const llm = report.providers.find((p) => p.provider === "LLM");
    expect(llm?.status).toBe("missing_key");
    expect(report.warnings.length).toBeGreaterThan(0);
  });

  test("Mode 2 with stub LLM is blocking", () => {
    process.env.KVKK_MODE = "2";
    const report = validateProductionConfig();
    expect(report.mode).toBe("mode2_production");
    expect(report.blockingIssues.length).toBeGreaterThan(0);
    expect(report.blockingIssues.some((i) => i.includes("LLM"))).toBe(true);
  });

  test("Mode 2 with all critical providers configured is not blocking", () => {
    process.env.KVKK_MODE = "2";
    process.env.LLM_PROVIDER = "openrouter";
    process.env.OPENROUTER_API_KEY = "test-key";
    process.env.EMBEDDING_PROVIDER = "ollama";
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";
    process.env.NER_PROVIDER = "ollama";
    process.env.OCR_PROVIDER = "stub";
    process.env.VOICE_PROVIDER = "stub";
    process.env.RERANKER_PROVIDER = "ollama";

    const report = validateProductionConfig();
    expect(report.mode).toBe("mode2_production");
    expect(report.blockingIssues).toHaveLength(0);
  });

  test("ollama embedding does not require API key", () => {
    process.env.EMBEDDING_PROVIDER = "ollama";
    process.env.OLLAMA_BASE_URL = "http://localhost:11434";
    const report = validateProductionConfig();
    const embedding = report.providers.find((p) => p.provider === "Embedding");
    expect(embedding?.status).toBe("ok");
  });

  test("openrouter NER does not require OLLAMA_BASE_URL", () => {
    process.env.NER_PROVIDER = "openrouter";
    process.env.OPENROUTER_API_KEY = "test-key";
    const report = validateProductionConfig();
    const ner = report.providers.find((p) => p.provider === "NER");
    expect(ner?.status).toBe("ok");
  });

  test("openrouter NER reports missing API key", () => {
    process.env.NER_PROVIDER = "openrouter";
    const report = validateProductionConfig();
    const ner = report.providers.find((p) => p.provider === "NER");
    expect(ner?.status).toBe("missing_key");
  });

  test("logProductionConfigReport does not throw", () => {
    const report = validateProductionConfig();
    expect(() => logProductionConfigReport(report)).not.toThrow();
  });
});
