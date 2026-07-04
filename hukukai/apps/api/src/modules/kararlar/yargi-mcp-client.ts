import type { CourtSource, DecisionText, LegalDecision } from "@hukukai/domain";

// SPEC-012 / D18 — Yargı MCP client adapter
// Wraps the external `saidsurucu/yargi-mcp` MCP server behind our own interface.
// The tool layer (ToolValidator, caching, audit) sits between this adapter and the agent.
//
// Env vars:
//   YARGI_MCP_TRANSPORT=stub|stdio|http  (default: stub)
//   YARGI_MCP_COMMAND=uvx                (for stdio transport)
//   YARGI_MCP_ARGS=yargi-mcp             (for stdio transport)
//   YARGI_MCP_URL=http://localhost:8080  (for http transport)

export type SearchParams = {
  court: CourtSource;
  keywords: string;
  daire?: string;
  dateFrom?: string;
  dateTo?: string;
  exactPhrase?: string;
  page?: number;
};

export type GetDecisionParams = {
  decisionId: string;
  court: CourtSource;
};

export interface YargiMcpClient {
  search(params: SearchParams): Promise<{ items: LegalDecision[]; total?: number }>;
  getDecision(params: GetDecisionParams): Promise<DecisionText>;
}

// --- Stub client (dev/test) ---

export class StubYargiMcpClient implements YargiMcpClient {
  async search(params: SearchParams): Promise<{ items: LegalDecision[]; total?: number }> {
    const { court, keywords } = params;
    return {
      items: [
        {
          id: `stub-${court}-1`,
          court,
          daire: params.daire ?? "1. Hukuk Dairesi",
          date: params.dateFrom ?? "2024-01-15",
          esasNo: "2023/1234",
          kararNo: "2024/5678",
          snippet: `Örnek ${court} kararı — "${keywords}" araması için stub sonuç.`,
          url: `https://example.com/${court}/stub-1`,
        },
      ],
      total: 1,
    };
  }

  async getDecision(params: GetDecisionParams): Promise<DecisionText> {
    return {
      id: params.decisionId,
      court: params.court,
      markdown: `# Karar ${params.decisionId}\n\nBu bir stub karar metnidir.\n\n## Gerekçe\n\n${params.decisionId} numaralı karar için stub içerik.`,
      url: `https://example.com/${params.court}/${params.decisionId}`,
    };
  }
}

// --- Singleton ---

let client: YargiMcpClient | null = null;

export function getYargiMcpClient(): YargiMcpClient {
  if (client) return client;

  const transport = process.env.YARGI_MCP_TRANSPORT ?? "stub";

  switch (transport) {
    case "stub":
      client = new StubYargiMcpClient();
      break;
    case "stdio":
    case "http":
      // TODO: Implement real MCP transport (stdio via child_process or http via fetch)
      // For now, fall back to stub with a warning
      console.warn(
        `[kararlar] YARGI_MCP_TRANSPORT=${transport} not yet implemented, using stub`,
      );
      client = new StubYargiMcpClient();
      break;
    default:
      client = new StubYargiMcpClient();
  }

  return client;
}

export function setYargiMcpClient(c: YargiMcpClient): void {
  client = c;
}
