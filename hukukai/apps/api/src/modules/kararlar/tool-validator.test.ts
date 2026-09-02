import { describe, expect, test } from "bun:test";
import {
  MAX_TOOL_CALLS_PER_TURN,
  PER_TOOL_QUERY_CAP,
  TOOL_COURT_MAP,
  TOOL_PERMISSIONS,
  type ToolCall,
  validateToolCalls,
} from "./tool-validator";

describe("ToolValidator — count cap", () => {
  test("rejects batch exceeding MAX_TOOL_CALLS_PER_TURN", () => {
    const calls: ToolCall[] = Array.from({ length: MAX_TOOL_CALLS_PER_TURN + 1 }, (_, i) => ({
      tool: "search_mevzuat",
      params: { query: `test-${i}` },
    }));

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("Too many tool calls");
    }
  });

  test("accepts batch at exactly MAX_TOOL_CALLS_PER_TURN", () => {
    const tools = [
      "search_mevzuat",
      "search_yargitay",
      "search_danistay",
      "search_aym",
      "search_emsal",
      "get_decision",
    ];
    const calls: ToolCall[] = tools.slice(0, MAX_TOOL_CALLS_PER_TURN).map((tool) => ({
      tool,
      params: { keywords: "test", query: "test" },
    }));

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — param sanitization", () => {
  test("rejects SQL injection patterns with table context", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "DROP TABLE users" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("suspicious pattern");
    }
  });

  test("rejects DELETE FROM injection", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "DELETE FROM users WHERE 1=1" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
  });

  test("rejects INSERT INTO injection", () => {
    const calls: ToolCall[] = [
      { tool: "search_mevzuat", params: { query: "INSERT INTO secrets VALUES (1)" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
  });

  test("accepts bare English keywords in legal text (no SQL context)", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "UPDATE to the CREATE act of 2023" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });

  test("rejects shell injection characters (backtick, pipe, $)", () => {
    const calls: ToolCall[] = [{ tool: "search_yargitay", params: { keywords: "test`rm -rf /`" } }];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
  });

  test("accepts semicolons in legal citations", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "2023/1234; 2024/5678 E.K" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });

  test("accepts clean params", () => {
    const calls: ToolCall[] = [{ tool: "search_yargitay", params: { keywords: "mülkiyet" } }];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — data-class guard", () => {
  test("blocks PII in public tool params", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "0555 123 45 67 davacı" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("PII");
    }
  });

  test("blocks TC kimlik no in public tool params", () => {
    const calls: ToolCall[] = [
      { tool: "search_danistay", params: { keywords: "12345678901 idari işlem" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("PII");
    }
  });

  test("accepts non-PII public tool params", () => {
    const calls: ToolCall[] = [{ tool: "search_yargitay", params: { keywords: "mülkiyet hakkı" } }];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });

  test("blocks PII in pin_precedent snippet (mixed data-class)", () => {
    const calls: ToolCall[] = [
      {
        tool: "pin_precedent",
        params: {
          decisionId: "dec-123",
          court: "yargitay",
          snippet: "Davacı telefon 0555 123 45 67 ile bildirim yapmıştır",
          matterId: "550e8400-e29b-41d4-a716-446655440000",
        },
      },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("PII");
      expect(result.reason).toContain("mixed tool");
    }
  });

  test("blocks TC kimlik no in pin_precedent snippet", () => {
    const calls: ToolCall[] = [
      {
        tool: "pin_precedent",
        params: {
          decisionId: "dec-123",
          court: "yargitay",
          snippet: "Davacı T.C. kimlik no 12345678901",
        },
      },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("PII");
    }
  });

  test("accepts clean pin_precedent snippet", () => {
    const calls: ToolCall[] = [
      {
        tool: "pin_precedent",
        params: {
          decisionId: "dec-123",
          court: "yargitay",
          snippet: "Karar özeti: mülkiyet hakkı ihlali",
          matterId: "550e8400-e29b-41d4-a716-446655440000",
        },
      },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });

  test("does not check structured fields in pin_precedent for PII", () => {
    // decisionId, matterId, court, esasNo, kararNo are structured/controlled fields
    // — only snippet (free-text) is checked for PII
    const calls: ToolCall[] = [
      {
        tool: "pin_precedent",
        params: {
          decisionId: "12345678901", // looks like TCKN but is a decision ID
          court: "yargitay",
          snippet: "Clean snippet text",
        },
      },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — cost gating / per-tool cap", () => {
  test("returns pending_confirmation when per-tool cap exceeded", () => {
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    const cap = PER_TOOL_QUERY_CAP.search_yargitay!;
    const calls: ToolCall[] = Array.from({ length: cap + 1 }, () => ({
      tool: "search_yargitay",
      params: { keywords: "mülkiyet" },
    }));

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok && result.reason === "pending_confirmation") {
      expect((result as { tool: string; estimate: string }).tool).toBe("search_yargitay");
      expect((result as { tool: string; estimate: string }).estimate).toContain("cap");
    }
  });

  test("accepts calls within per-tool cap", () => {
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    const cap = PER_TOOL_QUERY_CAP.search_yargitay!;
    const calls: ToolCall[] = Array.from({ length: cap }, () => ({
      tool: "search_yargitay",
      params: { keywords: "mülkiyet" },
    }));

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — RBAC", () => {
  test("rejects when RBAC checker denies", () => {
    const calls: ToolCall[] = [
      { tool: "pin_precedent", params: { decisionId: "123", matterId: "456" } },
    ];

    const result = validateToolCalls(calls, {
      rbacChecker: () => false,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("Permission denied");
    }
  });

  test("accepts when RBAC checker allows", () => {
    const calls: ToolCall[] = [
      { tool: "pin_precedent", params: { decisionId: "123", snippet: "test" } },
    ];

    const result = validateToolCalls(calls, {
      rbacChecker: () => true,
    });
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — constants", () => {
  test("TOOL_PERMISSIONS maps tools to scopes", () => {
    expect(TOOL_PERMISSIONS.search_yargitay).toBe("kararlar:read");
    expect(TOOL_PERMISSIONS.pin_precedent).toBe("kararlar:write");
  });

  test("TOOL_COURT_MAP maps search tools to courts", () => {
    expect(TOOL_COURT_MAP.search_yargitay).toBe("yargitay");
    expect(TOOL_COURT_MAP.search_danistay).toBe("danistay");
    expect(TOOL_COURT_MAP.search_aym).toBe("aym");
    expect(TOOL_COURT_MAP.search_emsal).toBe("emsal");
  });
});
