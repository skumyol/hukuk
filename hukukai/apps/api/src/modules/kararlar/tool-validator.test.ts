import { describe, expect, test } from "bun:test";
import {
  MAX_TOOL_CALLS_PER_TURN,
  PER_TOOL_QUERY_CAP,
  TOOL_COURT_MAP,
  TOOL_PERMISSIONS,
  validateToolCalls,
  type ToolCall,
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
    const tools = ["search_mevzuat", "search_yargitay", "search_danistay", "search_aym", "search_emsal", "get_decision"];
    const calls: ToolCall[] = tools.slice(0, MAX_TOOL_CALLS_PER_TURN).map((tool) => ({
      tool,
      params: { keywords: "test", query: "test" },
    }));

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — param sanitization", () => {
  test("rejects SQL injection patterns", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "DROP TABLE users" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toContain("suspicious pattern");
    }
  });

  test("rejects shell injection characters", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "test; rm -rf /" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(false);
  });

  test("accepts clean params", () => {
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "mülkiyet" } },
    ];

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
    const calls: ToolCall[] = [
      { tool: "search_yargitay", params: { keywords: "mülkiyet hakkı" } },
    ];

    const result = validateToolCalls(calls);
    expect(result.ok).toBe(true);
  });
});

describe("ToolValidator — cost gating / per-tool cap", () => {
  test("returns pending_confirmation when per-tool cap exceeded", () => {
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
