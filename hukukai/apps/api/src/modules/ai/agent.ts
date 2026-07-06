// SPEC-012 — Agent + Tools integration
// MVP = single orchestrator turn, not multi-agent (D33 deferred)
// ToolValidator handles: count cap (6/turn), injection sanitization, PII data-class guard, per-tool query cap, RBAC
//
// NOTE: This module is scaffold for the future multi-turn agent flow (D33).
// It is NOT wired into the orchestrator yet. The orchestrator (orchestrator.ts)
// does its own LLM call + JSON parsing. When D33 is unblocked, the orchestrator
// should call runAgentTurn() instead of its inline LLM call, and tool execution
// + audit events should be added here.
// Tests exercise this module in isolation.

import type { LlmProvider, Msg } from "../providers/llm/types";
import { validateToolCalls, type ToolCall, type ToolValidationResult } from "../kararlar/tool-validator";

export type AgentResult = {
  text: string;
  toolCalls: ToolCall[];
  pendingConfirmation?: { tool: string; estimate: string };
  tokenBudgetUsed: number;
};

export type AgentTurnParams = {
  query: string;
  contextChunks?: string[];
  provider: LlmProvider;
  rbacChecker?: (tool: string) => boolean;
  callCountByTool?: Record<string, number>;
  maxTokens?: number;
};

const SYSTEM_PROMPT = `Sen bir Türk hukuk asistanısın. Aşağıdaki araçları kullanabilirsin:

Araçlar:
- search_yargitay: Yargıtay kararlarında arama yap
- search_danistay: Danıştay kararlarında arama yap
- search_aym: Anayasa Mahkemesi kararlarında arama yap
- search_emsal: Emsal kararlarda arama yap
- search_mevzuat: Mevzuat (kanun, yönetmelik) araması yap
- get_decision: Belirli bir kararın metnini getir

Kurallar:
1. Önce bağlam belgelerini kontrol et, yeterli bilgi varsa araç kullanma.
2. Araç çağrısı gerekiyorsa, JSON formatında belirt: { "tool_calls": [{ "tool": "...", "params": {...} }] }
3. PII (TCKN, telefon, IBAN) içeren sorgular araç parametrelerine konamaz.
4. Her turda en fazla 6 araç çağrısı yapabilirsin.
5. Araç sonuçları geldikten sonra, kaynak belirterek cevap ver.

Çıktı formatı:
- Araç çağrısı gerekiyorsa: { "tool_calls": [...] }
- Cevap: { "answer": "...", "claims": [{ "text": "...", "citedChunkIds": [...] }] }`;

export async function runAgentTurn(params: AgentTurnParams): Promise<AgentResult> {
  const messages: Msg[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: buildUserMessage(params) },
  ];

  const completion = await params.provider.chat(messages, {
    temperature: 0.2,
    maxTokens: params.maxTokens ?? 2000,
  });

  const tokenBudgetUsed = (completion.promptTokens ?? 0) + (completion.completionTokens ?? 0);

  // Parse tool calls from response
  const toolCalls = parseToolCalls(completion.text);

  if (toolCalls.length === 0) {
    return {
      text: completion.text,
      toolCalls: [],
      tokenBudgetUsed,
    };
  }

  // Validate tool calls
  const validation: ToolValidationResult = validateToolCalls(toolCalls, {
    rbacChecker: params.rbacChecker,
    callCountByTool: params.callCountByTool,
  });

  if (!validation.ok) {
    if (validation.reason === "pending_confirmation") {
      return {
        text: completion.text,
        toolCalls: [],
        pendingConfirmation: {
          tool: (validation as { tool: string }).tool,
          estimate: (validation as { estimate: string }).estimate,
        },
        tokenBudgetUsed,
      };
    }

    // Validation failed — return text without executing tools
    return {
      text: `Araç doğrulaması başarısız: ${validation.reason}`,
      toolCalls: [],
      tokenBudgetUsed,
    };
  }

  return {
    text: completion.text,
    toolCalls: validation.calls,
    tokenBudgetUsed,
  };
}

function buildUserMessage(params: AgentTurnParams): string {
  let msg = `Soru: ${params.query}`;
  if (params.contextChunks && params.contextChunks.length > 0) {
    msg += `\n\nBağlam:\n${params.contextChunks.join("\n\n")}`;
  }
  return msg;
}

type LlmToolCallResponse = {
  tool: string;
  params: Record<string, unknown>;
};

function parseToolCalls(text: string): ToolCall[] {
  try {
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      if (parsed.tool_calls && Array.isArray(parsed.tool_calls)) {
        return parsed.tool_calls
          .filter((tc: unknown) => typeof tc === "object" && tc !== null && "tool" in tc)
          .map((tc: LlmToolCallResponse) => ({
            tool: String(tc.tool),
            params: tc.params && typeof tc.params === "object" ? tc.params : {},
          }));
      }
    }
  } catch {
    // Not JSON or no tool calls
  }
  return [];
}
