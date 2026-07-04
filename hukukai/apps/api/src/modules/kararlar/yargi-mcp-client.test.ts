import { describe, expect, test } from "bun:test";
import { StubYargiMcpClient, getYargiMcpClient, setYargiMcpClient } from "./yargi-mcp-client";

describe("YargiMcpClient — Stub", () => {
  test("search returns stub decisions", async () => {
    const client = new StubYargiMcpClient();
    const result = await client.search({
      court: "yargitay",
      keywords: "mülkiyet",
      page: 1,
    });

    expect(result.items.length).toBeGreaterThan(0);
    expect(result.items[0].court).toBe("yargitay");
    expect(result.items[0].snippet).toContain("mülkiyet");
  });

  test("search respects court parameter", async () => {
    const client = new StubYargiMcpClient();
    const result = await client.search({
      court: "danistay",
      keywords: "idari işlem",
    });

    expect(result.items[0].court).toBe("danistay");
  });

  test("search respects daire parameter", async () => {
    const client = new StubYargiMcpClient();
    const result = await client.search({
      court: "yargitay",
      keywords: "test",
      daire: "3. Hukuk Dairesi",
    });

    expect(result.items[0].daire).toBe("3. Hukuk Dairesi");
  });

  test("getDecision returns markdown text", async () => {
    const client = new StubYargiMcpClient();
    const result = await client.getDecision({
      decisionId: "test-123",
      court: "yargitay",
    });

    expect(result.id).toBe("test-123");
    expect(result.court).toBe("yargitay");
    expect(result.markdown).toContain("Karar");
  });
});

describe("YargiMcpClient — singleton", () => {
  test("getYargiMcpClient returns stub by default", () => {
    setYargiMcpClient(null as unknown as import("./yargi-mcp-client").YargiMcpClient);
    const client = getYargiMcpClient();
    expect(client).toBeDefined();
  });
});
