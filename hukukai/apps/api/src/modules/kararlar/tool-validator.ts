import type { CourtSource } from "@hukukai/domain";

// SPEC-012 §4 — ToolValidator safety layer
// Runs on every tool-call batch the model proposes, before execution.
// Enforces: count cap, param sanitization, data-class guard, cost gating, RBAC.

export const MAX_TOOL_CALLS_PER_TURN = 6;

export const PER_TOOL_QUERY_CAP: Record<string, number> = {
  search_yargitay: 3,
  search_danistay: 3,
  search_aym: 3,
  search_emsal: 3,
  search_mevzuat: 5,
  get_decision: 5,
  pin_precedent: 1,
};

// SQL/shell-injection patterns in string params
// SQL: match SQL-syntax context (e.g. "DROP TABLE", "DELETE FROM") rather than bare keywords
//   — bare English words like "UPDATE" or "CREATE" can appear in legal text
// Shell: block genuinely dangerous chars ($, `, |, <>) but NOT semicolons,
//   which appear in Turkish legal citations (e.g. "2023/1234; 2024/5678")
const INJECTION_PATTERNS = [
  /\b(DROP\s+TABLE|DELETE\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|EXEC(UTE)?\s+|ALTER\s+TABLE|CREATE\s+(TABLE|INDEX|DATABASE)|TRUNCATE\s+TABLE)\b/i,
  /[$`|<>]/,
];

// PII patterns — Turkish phone numbers, TC kimlik no, IBAN
const PII_PATTERNS = [
  /0\s*5\d{2}\s*\d{3}\s*\d{2}\s*\d{2}/, // Turkish mobile phone
  /\b\d{11}\b/, // TC Kimlik No (11 digits)
  /TR\s*\d{2}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}\s*\d{4}/, // IBAN
];

export type ToolCall = {
  tool: string;
  params: Record<string, unknown>;
};

export type ToolValidationResult =
  | { ok: true; calls: ToolCall[] }
  | { ok: false; reason: string; rejectedCalls?: number }
  | { ok: false; reason: "pending_confirmation"; tool: string; estimate: string };

export type RbacChecker = (tool: string) => boolean;

export function validateToolCalls(
  calls: ToolCall[],
  options: {
    rbacChecker?: RbacChecker;
    callCountByTool?: Record<string, number>;
  } = {},
): ToolValidationResult {
  // 1. Count cap
  if (calls.length > MAX_TOOL_CALLS_PER_TURN) {
    return {
      ok: false,
      reason: `Too many tool calls: ${calls.length} > ${MAX_TOOL_CALLS_PER_TURN}`,
      rejectedCalls: calls.length,
    };
  }

  // Track per-tool call counts across the turn
  const perToolCounts: Record<string, number> = { ...(options.callCountByTool ?? {}) };

  for (const call of calls) {
    // 2. Param sanitization
    const sanitized = sanitizeParams(call.tool, call.params);
    if (!sanitized.ok) {
      return { ok: false, reason: sanitized.reason };
    }

    // 3. Data-class guard: public tools must not contain PII
    const dataClassCheck = checkDataClass(call.tool, call.params);
    if (!dataClassCheck.ok) {
      return { ok: false, reason: dataClassCheck.reason };
    }

    // 4. Cost gating / per-tool query cap
    const cap = PER_TOOL_QUERY_CAP[call.tool];
    if (cap !== undefined) {
      perToolCounts[call.tool] = (perToolCounts[call.tool] ?? 0) + 1;
      if (perToolCounts[call.tool] > cap) {
        return {
          ok: false,
          reason: "pending_confirmation",
          tool: call.tool,
          estimate: `${call.tool} called ${perToolCounts[call.tool]} times (cap: ${cap})`,
        };
      }
    }

    // 5. RBAC
    if (options.rbacChecker && !options.rbacChecker(call.tool)) {
      return { ok: false, reason: `Permission denied for tool: ${call.tool}` };
    }
  }

  return { ok: true, calls };
}

function sanitizeParams(
  tool: string,
  params: Record<string, unknown>,
): { ok: true } | { ok: false; reason: string } {
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") {
      for (const pattern of INJECTION_PATTERNS) {
        if (pattern.test(value)) {
          return {
            ok: false,
            reason: `Param "${key}" in tool "${tool}" contains suspicious pattern`,
          };
        }
      }
    }
  }
  return { ok: true };
}

function checkDataClass(
  tool: string,
  params: Record<string, unknown>,
): { ok: true } | { ok: false; reason: string } {
  // Public legal-research tools must not contain PII
  const publicTools = [
    "search_yargitay",
    "search_danistay",
    "search_aym",
    "search_emsal",
    "search_mevzuat",
    "get_decision",
  ];

  if (publicTools.includes(tool)) {
    for (const [key, value] of Object.entries(params)) {
      if (typeof value === "string") {
        for (const pattern of PII_PATTERNS) {
          if (pattern.test(value)) {
            return {
              ok: false,
              reason: `Data-class guard: param "${key}" in public tool "${tool}" contains PII — blocked`,
            };
          }
        }
      }
    }
  }

  // Mixed data-class tools (public→tenant index): check only free-text params for PII
  // pin_precedent has data_class: mixed (SPEC-012 §3.3) — snippet is free-text from
  // public decisions and could contain PII; structured fields (decisionId, matterId,
  // court, etc.) are UUIDs/enums/controlled-format and are not checked.
  const mixedToolPiiCheckedParams: Record<string, string[]> = {
    pin_precedent: ["snippet"],
  };

  const checkedParams = mixedToolPiiCheckedParams[tool];
  if (checkedParams) {
    for (const key of checkedParams) {
      const value = params[key];
      if (typeof value === "string") {
        for (const pattern of PII_PATTERNS) {
          if (pattern.test(value)) {
            return {
              ok: false,
              reason: `Data-class guard: param "${key}" in mixed tool "${tool}" contains PII — blocked`,
            };
          }
        }
      }
    }
  }

  return { ok: true };
}

// Tool name → permission scope mapping
export const TOOL_PERMISSIONS: Record<string, string> = {
  search_yargitay: "kararlar:read",
  search_danistay: "kararlar:read",
  search_aym: "kararlar:read",
  search_emsal: "kararlar:read",
  search_mevzuat: "kararlar:read",
  get_decision: "kararlar:read",
  pin_precedent: "kararlar:write",
};

// Tool name → court source mapping (for search tools)
export const TOOL_COURT_MAP: Record<string, CourtSource> = {
  search_yargitay: "yargitay",
  search_danistay: "danistay",
  search_aym: "aym",
  search_emsal: "emsal",
};
