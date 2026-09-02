import { describe, expect, test } from "bun:test";
import {
  getYargiMcpClient,
  HttpMcpTransport,
  McpYargiClient,
  parseHttpMcpResponse,
  StubYargiMcpClient,
  setYargiMcpClient,
} from "./yargi-mcp-client";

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

describe("YargiMcpClient — MCP normalization", () => {
  test("maps Yargıtay MCP decisions into the domain contract", async () => {
    const client = new McpYargiClient({
      async callTool(name, args) {
        expect(name).toBe("search_yargitay_detailed");
        expect(args.arananKelime).toBe("mülkiyet");
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                decisions: [
                  {
                    id: "yrg-1",
                    daire: "1. Hukuk Dairesi",
                    esasNo: "2024/1",
                    kararNo: "2024/2",
                    kararTarihi: "01.02.2024",
                    document_url: "https://example.test/yrg-1",
                  },
                ],
                total_records: 12,
              }),
            },
          ],
        };
      },
    });

    const result = await client.search({ court: "yargitay", keywords: "mülkiyet" });
    expect(result.total).toBe(12);
    expect(result.items[0]).toMatchObject({
      id: "yrg-1",
      court: "yargitay",
      daire: "1. Hukuk Dairesi",
      esasNo: "2024/1",
      kararNo: "2024/2",
    });
  });

  test("maps MCP document text into DecisionText", async () => {
    const client = new McpYargiClient({
      async callTool(name, args) {
        expect(name).toBe("get_emsal_document_markdown");
        expect(args.id).toBe("emsal-1");
        return {
          content: [{ type: "text", text: JSON.stringify({ markdown: "# Karar\nMetin" }) }],
        };
      },
    });

    const result = await client.getDecision({ court: "emsal", decisionId: "emsal-1" });
    expect(result.markdown).toContain("Metin");
  });

  test("parses streamable HTTP MCP event responses", () => {
    const response = parseHttpMcpResponse(
      'event: message\ndata: {"jsonrpc":"2.0","id":"1","result":{"ok":true}}\n\n',
    );
    expect(response.result).toEqual({ ok: true });
  });

  test("HttpMcpTransport initializes then calls tools", async () => {
    const calls: unknown[] = [];
    const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
      calls.push(JSON.parse(String(init?.body)));
      const body =
        calls.length === 1
          ? { jsonrpc: "2.0", id: (calls[0] as { id: string }).id, result: {} }
          : calls.length === 2
            ? { jsonrpc: "2.0", result: {} }
            : {
                jsonrpc: "2.0",
                id: (calls[2] as { id: string }).id,
                result: { content: [{ type: "text", text: '{"decisions":[]}' }] },
              };
      return new Response(JSON.stringify(body), {
        headers: { "mcp-session-id": "session-1" },
      });
    }) as typeof fetch;

    const transport = new HttpMcpTransport("https://example.test/mcp", 30_000, fetcher);
    await transport.callTool("search_yargitay_detailed", { arananKelime: "test" });
    expect(calls.map((call) => (call as { method: string }).method)).toEqual([
      "initialize",
      "notifications/initialized",
      "tools/call",
    ]);
  });
});
