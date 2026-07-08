import { describe, expect, test } from "bun:test";
import { OpenRouterLlmProvider } from "./openrouter";

const runLiveAiTests = process.env.RUN_LIVE_AI_TESTS === "1";
const describeLive = runLiveAiTests ? describe : describe.skip;

describeLive("OpenRouter live AI endpoint", () => {
  test("answers a minimal prompt through the real endpoint", async () => {
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new Error("OPENROUTER_API_KEY is required when RUN_LIVE_AI_TESTS=1");
    }

    const provider = new OpenRouterLlmProvider({
      apiKey,
      baseURL: process.env.OPENROUTER_BASE_URL,
      model: process.env.LLM_MODEL ?? "deepseek/deepseek-v4-flash",
      siteUrl: process.env.OPENROUTER_SITE_URL,
      siteTitle: process.env.OPENROUTER_SITE_TITLE,
    });

    const result = await provider.chat(
      [
        {
          role: "user",
          content: "Reply with only this token: HUKUKAI_OK",
        },
      ],
      { temperature: 0, maxTokens: 12 },
    );

    expect(result.model).toBeTruthy();
    expect(result.text.trim()).toContain("HUKUKAI_OK");
  });
});
