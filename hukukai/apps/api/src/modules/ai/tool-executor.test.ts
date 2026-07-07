import { describe, expect, test } from "bun:test";
import { executeTools, formatToolResults } from "./tool-executor";
import type { ToolCall } from "../kararlar/tool-validator";
import { setYargiMcpClient, StubYargiMcpClient } from "../kararlar/yargi-mcp-client";

const stubActor = {
  tenantId: "00000000-0000-0000-0000-000000000000",
  userId: "00000000-0000-0000-0000-000000000001",
};

describe("tool-executor", () => {
  test("executes search_yargitay via stub Yargı MCP client", async () => {
    setYargiMcpClient(new StubYargiMcpClient());
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "alacak davası" } },
    ];
    const results = await executeTools(stubActor, calls);
    expect(results).toHaveLength(1);
    expect(results[0].tool).toBe("search_yargitay");
    expect(results[0].success).toBe(true);
    const parsed = JSON.parse(results[0].content);
    expect(parsed.items).toHaveLength(1);
    expect(parsed.items[0].court).toBe("yargitay");
  });

  test("executes get_decision via stub Yargı MCP client", async () => {
    setYargiMcpClient(new StubYargiMcpClient());
    const calls: ToolCall[] = [
      { tool: "get_decision", params: { decisionId: "test-1", court: "yargitay" } },
    ];
    const results = await executeTools(stubActor, calls);
    expect(results[0].success).toBe(true);
    const parsed = JSON.parse(results[0].content);
    expect(parsed.id).toBe("test-1");
    expect(parsed.court).toBe("yargitay");
  });

  test("executes search_mevzuat via stub provider", async () => {
    const calls: ToolCall[] = [
      { tool: "search_mevzuat", params: { kanun: "Türk Medeni Kanunu", madde: "1" } },
    ];
    const results = await executeTools(stubActor, calls);
    expect(results[0].success).toBe(true);
    const parsed = JSON.parse(results[0].content);
    expect(parsed.title).toContain("Medeni");
  });

  test("returns error for unknown tool", async () => {
    const calls: ToolCall[] = [
      { tool: "nonexistent_tool", params: {} },
    ];
    const results = await executeTools(stubActor, calls);
    expect(results[0].success).toBe(false);
    expect(results[0].error).toContain("Unknown tool");
  });

  test("formatToolResults formats successful results", () => {
    const results = [
      { tool: "search_yargitay", success: true, content: '{"items":[]}' },
    ];
    const formatted = formatToolResults(results);
    expect(formatted).toContain("search_yargitay");
    expect(formatted).toContain("başarılı");
    expect(formatted).toContain('{"items":[]}');
  });

  test("formatToolResults formats failed results", () => {
    const results = [
      { tool: "search_yargitay", success: false, content: "", error: "timeout" },
    ];
    const formatted = formatToolResults(results);
    expect(formatted).toContain("başarısız");
    expect(formatted).toContain("timeout");
  });

  test("formatToolResults formats multiple results", () => {
    const results = [
      { tool: "search_yargitay", success: true, content: '{"items":[]}' },
      { tool: "get_decision", success: false, content: "", error: "not found" },
    ];
    const formatted = formatToolResults(results);
    expect(formatted).toContain("search_yargitay");
    expect(formatted).toContain("get_decision");
    expect(formatted).toContain("başarılı");
    expect(formatted).toContain("başarısız");
  });

  test("executes multiple tool calls in parallel", async () => {
    setYargiMcpClient(new StubYargiMcpClient());
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "test1" } },
      { tool: "search_danistay", params: { keywords: "test2" } },
    ];
    const results = await executeTools(stubActor, calls);
    expect(results).toHaveLength(2);
    expect(results[0].success).toBe(true);
    expect(results[1].success).toBe(true);
    expect(JSON.parse(results[0].content).items[0].court).toBe("yargitay");
    expect(JSON.parse(results[1].content).items[0].court).toBe("danistay");
  });
});
