import { describe, expect, test } from "bun:test";
import { runAgentTurn, MAX_AGENT_TURNS } from "./agent";
import { StubLlmProvider } from "../providers/llm/stub";
import { setLlmProvider } from "../providers";
import type { ToolCall } from "../kararlar/tool-validator";
import type { Msg } from "../providers/llm/types";

describe("agent", () => {
  test("returns text without tool calls when no tools needed", async () => {
    const provider = new StubLlmProvider();
    const result = await runAgentTurn({
      query: "Dava açma süresi nedir?",
      provider,
    });
    expect(result.text).toBeDefined();
    expect(result.toolCalls).toHaveLength(0);
  });

  test("parses tool calls from LLM response", async () => {
    // Create a mock provider that returns tool calls
    const mockProvider = {
      id: "mock",
      hosting: "local" as const,
      model: "mock-model",
      async chat() {
        return {
          text: JSON.stringify({
            tool_calls: [
              { tool: "search_yargitay", params: { keywords: "alacak davası" } },
            ],
          }),
          promptTokens: 100,
          completionTokens: 50,
          model: "mock-model",
        };
      },
      async *chatStream() {
        yield { text: "test", done: true };
      },
    };

    const result = await runAgentTurn({
      query: "Yargıtay kararları ara",
      provider: mockProvider,
    });

    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0].tool).toBe("search_yargitay");
  });

  test("validates tool call count cap", async () => {
    const mockProvider = {
      id: "mock",
      hosting: "local" as const,
      model: "mock-model",
      async chat() {
        const calls: ToolCall[] = [];
        for (let i = 0; i < 7; i++) {
          calls.push({ tool: "search_yargitay", params: { keywords: `query${i}` } });
        }
        return {
          text: JSON.stringify({ tool_calls: calls }),
          promptTokens: 100,
          completionTokens: 50,
          model: "mock-model",
        };
      },
      async *chatStream() {
        yield { text: "test", done: true };
      },
    };

    const result = await runAgentTurn({
      query: "Too many tool calls",
      provider: mockProvider,
    });

    expect(result.toolCalls).toHaveLength(0);
    expect(result.text).toContain("başarısız");
  });

  test("handles pending_confirmation for per-tool query cap", async () => {
    const mockProvider = {
      id: "mock",
      hosting: "local" as const,
      model: "mock-model",
      async chat() {
        return {
          text: JSON.stringify({
            tool_calls: [
              { tool: "search_yargitay", params: { keywords: "test4" } },
            ],
          }),
          promptTokens: 100,
          completionTokens: 50,
          model: "mock-model",
        };
      },
      async *chatStream() {
        yield { text: "test", done: true };
      },
    };

    // callCountByTool already has 3 calls to search_yargitay (cap is 3)
    const result = await runAgentTurn({
      query: "Another search",
      provider: mockProvider,
      callCountByTool: { search_yargitay: 3 },
    });

    expect(result.pendingConfirmation).toBeDefined();
    expect(result.pendingConfirmation?.tool).toBe("search_yargitay");
  });

  test("RBAC checker rejects unauthorized tool", async () => {
    const mockProvider = {
      id: "mock",
      hosting: "local" as const,
      model: "mock-model",
      async chat() {
        return {
          text: JSON.stringify({
            tool_calls: [
              { tool: "pin_precedent", params: { decisionId: "123", snippet: "test" } },
            ],
          }),
          promptTokens: 100,
          completionTokens: 50,
          model: "mock-model",
        };
      },
      async *chatStream() {
        yield { text: "test", done: true };
      },
    };

    const result = await runAgentTurn({
      query: "Pin a precedent",
      provider: mockProvider,
      rbacChecker: () => false, // Deny all
    });

    expect(result.toolCalls).toHaveLength(0);
    expect(result.text).toContain("Permission denied");
  });

  test("tracks token budget", async () => {
    const provider = new StubLlmProvider();
    const result = await runAgentTurn({
      query: "Test query",
      provider,
    });
    expect(result.tokenBudgetUsed).toBeGreaterThanOrEqual(0);
  });

  test("passes conversation history to provider", async () => {
    let receivedMessages: Msg[] = [];
    const mockProvider = {
      id: "mock",
      hosting: "local" as const,
      model: "mock-model",
      async chat(messages: Msg[]) {
        receivedMessages = messages;
        return {
          text: "Final answer",
          promptTokens: 100,
          completionTokens: 50,
          model: "mock-model",
        };
      },
      async *chatStream() {
        yield { text: "test", done: true };
      },
    };

    const history: Msg[] = [
      { role: "assistant", content: "Önceki araç çağrısı" },
      { role: "user", content: "Araç sonuçları: ..." },
    ];

    await runAgentTurn({
      query: "Devam et",
      provider: mockProvider,
      conversationHistory: history,
    });

    // System prompt + 2 history messages + 1 current user message = 4
    expect(receivedMessages).toHaveLength(4);
    expect(receivedMessages[0].role).toBe("system");
    expect(receivedMessages[1].role).toBe("assistant");
    expect(receivedMessages[1].content).toBe("Önceki araç çağrısı");
    expect(receivedMessages[2].role).toBe("user");
    expect(receivedMessages[2].content).toContain("Araç sonuçları");
    expect(receivedMessages[3].role).toBe("user");
    expect(receivedMessages[3].content).toContain("Devam et");
  });

  test("MAX_AGENT_TURNS is 3", () => {
    expect(MAX_AGENT_TURNS).toBe(3);
  });
});
