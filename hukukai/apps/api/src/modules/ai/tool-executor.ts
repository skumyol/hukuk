// SPEC-012 §6 — Tool execution dispatcher
// Takes validated ToolCall[] from the agent and dispatches to underlying clients.
// Read-only tools (search, get_decision, mevzuat) call the stub-backed clients directly,
// bypassing the CRUD audit wrapper (which requires a DB transaction).
// The orchestrator's persist layer handles audit for the overall AI run.
// pin_precedent is a write operation and goes through the CRUD layer (requires DB).

import type { CourtSource } from "@hukukai/domain";
import { pinPrecedent } from "../kararlar/crud";
import { getMevzuatProvider, type MevzuatSearchParams } from "../kararlar/mevzuat-provider";
import type { ToolCall } from "../kararlar/tool-validator";
import { TOOL_COURT_MAP } from "../kararlar/tool-validator";
import { getYargiMcpClient } from "../kararlar/yargi-mcp-client";

export type ToolResult = {
  tool: string;
  success: boolean;
  content: string;
  error?: string;
};

type ActorContext = {
  tenantId: string;
  userId: string;
};

export async function executeTools(
  actor: ActorContext,
  calls: ToolCall[],
  matterId?: string,
): Promise<ToolResult[]> {
  return Promise.all(calls.map((call) => executeTool(actor, call, matterId)));
}

async function executeTool(
  actor: ActorContext,
  call: ToolCall,
  matterId?: string,
): Promise<ToolResult> {
  try {
    switch (call.tool) {
      case "search_yargitay":
      case "search_danistay":
      case "search_aym":
      case "search_emsal": {
        const court = TOOL_COURT_MAP[call.tool] as CourtSource;
        const client = getYargiMcpClient();
        const result = await client.search({
          court,
          keywords: String(call.params.keywords ?? ""),
          daire: call.params.daire ? String(call.params.daire) : undefined,
          dateFrom: call.params.dateFrom ? String(call.params.dateFrom) : undefined,
          dateTo: call.params.dateTo ? String(call.params.dateTo) : undefined,
          exactPhrase: call.params.exactPhrase ? String(call.params.exactPhrase) : undefined,
        });
        return {
          tool: call.tool,
          success: true,
          content: JSON.stringify(result),
        };
      }

      case "get_decision": {
        const client = getYargiMcpClient();
        const result = await client.getDecision({
          decisionId: String(call.params.decisionId ?? ""),
          court: String(call.params.court ?? "yargitay") as CourtSource,
        });
        return {
          tool: call.tool,
          success: true,
          content: JSON.stringify(result),
        };
      }

      case "search_mevzuat": {
        const provider = getMevzuatProvider();
        const params: MevzuatSearchParams = {
          kanun: call.params.kanun ? String(call.params.kanun) : undefined,
          madde: call.params.madde ? String(call.params.madde) : undefined,
          query: call.params.query ? String(call.params.query) : undefined,
        };
        const result = await provider.fetch(params);
        return {
          tool: call.tool,
          success: true,
          content: JSON.stringify(result),
        };
      }

      case "pin_precedent": {
        const result = await pinPrecedent(
          actor,
          {
            decisionId: String(call.params.decisionId ?? ""),
            court: String(call.params.court ?? "yargitay") as CourtSource,
            snippet: call.params.snippet ? String(call.params.snippet) : "",
            matterId: call.params.matterId ? String(call.params.matterId) : matterId,
            daire: call.params.daire ? String(call.params.daire) : undefined,
            date: call.params.date ? String(call.params.date) : undefined,
            esasNo: call.params.esasNo ? String(call.params.esasNo) : undefined,
            kararNo: call.params.kararNo ? String(call.params.kararNo) : undefined,
            sourceUrl: call.params.sourceUrl ? String(call.params.sourceUrl) : undefined,
          },
          {
            toolName: call.tool,
            dataClass: "mixed",
            toolParams: call.params,
          },
        );
        return {
          tool: call.tool,
          success: true,
          content: JSON.stringify(result),
        };
      }

      default:
        return {
          tool: call.tool,
          success: false,
          error: `Unknown tool: ${call.tool}`,
          content: "",
        };
    }
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    return {
      tool: call.tool,
      success: false,
      error: errMsg,
      content: "",
    };
  }
}

export function formatToolResults(results: ToolResult[]): string {
  return results
    .map((r) => {
      if (!r.success) {
        return `Araç: ${r.tool}\nDurum: başarısız\nHata: ${r.error ?? "bilinmeyen hata"}`;
      }
      return `Araç: ${r.tool}\nDurum: başarılı\nSonuç: ${r.content}`;
    })
    .join("\n\n");
}
