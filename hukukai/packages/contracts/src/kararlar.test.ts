import { describe, expect, test } from "bun:test";
import { routeRegistry } from "./route-registry";
import {
  kararlarGetDecisionRequestSchema,
  kararlarListPinnedRequestSchema,
  kararlarPinPrecedentRequestSchema,
  kararlarSearchMevzuatRequestSchema,
  kararlarSearchRequestSchema,
  kararlarUnpinPrecedentRequestSchema,
} from "./schemas";

describe("Kararlar schemas — validation", () => {
  test("kararlarSearchRequestSchema validates valid input", () => {
    const result = kararlarSearchRequestSchema.safeParse({
      court: "yargitay",
      keywords: "mülkiyet hakkı",
    });
    expect(result.success).toBe(true);
  });

  test("kararlarSearchRequestSchema rejects missing court", () => {
    const result = kararlarSearchRequestSchema.safeParse({
      keywords: "mülkiyet",
    });
    expect(result.success).toBe(false);
  });

  test("kararlarSearchRequestSchema rejects missing keywords", () => {
    const result = kararlarSearchRequestSchema.safeParse({
      court: "yargitay",
    });
    expect(result.success).toBe(false);
  });

  test("kararlarSearchRequestSchema rejects invalid court", () => {
    const result = kararlarSearchRequestSchema.safeParse({
      court: "invalid",
      keywords: "test",
    });
    expect(result.success).toBe(false);
  });

  test("kararlarGetDecisionRequestSchema validates valid input", () => {
    const result = kararlarGetDecisionRequestSchema.safeParse({
      decisionId: "abc-123",
      court: "danistay",
    });
    expect(result.success).toBe(true);
  });

  test("kararlarSearchMevzuatRequestSchema validates with all optional fields", () => {
    const result = kararlarSearchMevzuatRequestSchema.safeParse({
      kanun: "Türk Medeni Kanunu",
      madde: "2",
      query: "ehliyet",
    });
    expect(result.success).toBe(true);
  });

  test("kararlarSearchMevzuatRequestSchema validates with empty object", () => {
    const result = kararlarSearchMevzuatRequestSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  test("kararlarPinPrecedentRequestSchema validates valid input", () => {
    const result = kararlarPinPrecedentRequestSchema.safeParse({
      decisionId: "dec-123",
      court: "yargitay",
      snippet: "Karar özeti...",
      matterId: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(true);
  });

  test("kararlarPinPrecedentRequestSchema rejects missing snippet", () => {
    const result = kararlarPinPrecedentRequestSchema.safeParse({
      decisionId: "dec-123",
      court: "yargitay",
    });
    expect(result.success).toBe(false);
  });

  test("kararlarListPinnedRequestSchema validates with optional filters", () => {
    const result = kararlarListPinnedRequestSchema.safeParse({
      matterId: "550e8400-e29b-41d4-a716-446655440000",
      court: "yargitay",
      limit: 10,
    });
    expect(result.success).toBe(true);
  });

  test("kararlarUnpinPrecedentRequestSchema validates valid UUID", () => {
    const result = kararlarUnpinPrecedentRequestSchema.safeParse({
      id: "550e8400-e29b-41d4-a716-446655440000",
    });
    expect(result.success).toBe(true);
  });

  test("kararlarUnpinPrecedentRequestSchema rejects non-UUID id", () => {
    const result = kararlarUnpinPrecedentRequestSchema.safeParse({
      id: "not-a-uuid",
    });
    expect(result.success).toBe(false);
  });
});

describe("Kararlar route registry — integrity", () => {
  const kararlarRoutes = routeRegistry.filter((r) => r.method.startsWith("kararlar."));

  test("has 6 kararlar routes", () => {
    expect(kararlarRoutes.length).toBe(6);
  });

  test("every kararlar route has a permission", () => {
    for (const route of kararlarRoutes) {
      expect(route.permission).toBeDefined();
    }
  });

  test("every kararlar route has a unique method", () => {
    const methods = kararlarRoutes.map((r) => r.method);
    expect(new Set(methods).size).toBe(methods.length);
  });

  test("every kararlar route has a unique pattern", () => {
    const patterns = kararlarRoutes.map((r) => r.pattern.source);
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  test("POST routes have request schemas", () => {
    for (const route of kararlarRoutes) {
      if (route.httpMethod === "POST") {
        expect(route.requestSchema).toBeDefined();
      }
    }
  });
});
