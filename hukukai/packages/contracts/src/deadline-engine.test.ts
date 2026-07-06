import { describe, expect, test } from "bun:test";
import {
  deadlineComputeRequestSchema,
  deadlineCreateFromComputationRequestSchema,
  deadlineOverrideRequestSchema,
  legalRuleListRequestSchema,
  holidayListRequestSchema,
} from "./schemas";

describe("SPEC-013 Deadline engine — Zod schema validation", () => {
  describe("deadlineComputeRequestSchema", () => {
    test("accepts valid compute request", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(true);
    });

    test("accepts compute request with matterId and assumptions", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        matterId: "00000000-0000-1000-8000-000000000001",
        jurisdiction: "CMK",
        ruleKey: "istinaf_cmk_v2",
        triggerEvent: "gerekceli_karar_tebligi",
        triggerDate: "2025-03-10",
        assumptions: {
          courtGrantedExtensionDays: 3,
          judicialVacationApplicableOverride: false,
        },
      });
      expect(result.success).toBe(true);
    });

    test("rejects invalid jurisdiction", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        jurisdiction: "INVALID",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });

    test("rejects missing ruleKey", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        jurisdiction: "HMK",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });

    test("rejects missing triggerDate", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
      });
      expect(result.success).toBe(false);
    });

    test("rejects invalid triggerEvent enum", () => {
      const result = deadlineComputeRequestSchema.safeParse({
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "invalid_event",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("deadlineCreateFromComputationRequestSchema", () => {
    test("accepts valid create-from-computation request", () => {
      const result = deadlineCreateFromComputationRequestSchema.safeParse({
        matterId: "00000000-0000-1000-8000-000000000001",
        label: "İstinaf başvuru süresi",
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(true);
    });

    test("rejects missing matterId", () => {
      const result = deadlineCreateFromComputationRequestSchema.safeParse({
        label: "İstinaf başvuru süresi",
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });

    test("rejects missing label", () => {
      const result = deadlineCreateFromComputationRequestSchema.safeParse({
        matterId: "00000000-0000-1000-8000-000000000001",
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });

    test("rejects invalid matterId format", () => {
      const result = deadlineCreateFromComputationRequestSchema.safeParse({
        matterId: "not-a-uuid",
        label: "Test",
        jurisdiction: "HMK",
        ruleKey: "istinaf_hukuk",
        triggerEvent: "tebligat",
        triggerDate: "2025-03-10",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("deadlineOverrideRequestSchema", () => {
    test("accepts valid override request", () => {
      const result = deadlineOverrideRequestSchema.safeParse({
        deadlineId: "00000000-0000-1000-8000-000000000001",
        overrideKind: "extension_days",
        newValue: "7",
        reason: "Mahkeme ek süre verdi",
        legalBasis: "HMK m.93",
      });
      expect(result.success).toBe(true);
    });

    test("rejects missing reason", () => {
      const result = deadlineOverrideRequestSchema.safeParse({
        deadlineId: "00000000-0000-1000-8000-000000000001",
        overrideKind: "extension_days",
        newValue: "7",
      });
      expect(result.success).toBe(false);
    });

    test("rejects invalid overrideKind", () => {
      const result = deadlineOverrideRequestSchema.safeParse({
        deadlineId: "00000000-0000-1000-8000-000000000001",
        overrideKind: "invalid_kind",
        newValue: "7",
        reason: "Test",
      });
      expect(result.success).toBe(false);
    });

    test("rejects empty newValue", () => {
      const result = deadlineOverrideRequestSchema.safeParse({
        deadlineId: "00000000-0000-1000-8000-000000000001",
        overrideKind: "extension_days",
        newValue: "",
        reason: "Test",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("legalRuleListRequestSchema", () => {
    test("accepts empty params (all optional)", () => {
      const result = legalRuleListRequestSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    test("accepts jurisdiction filter", () => {
      const result = legalRuleListRequestSchema.safeParse({
        jurisdiction: "HMK",
      });
      expect(result.success).toBe(true);
    });

    test("accepts all filters", () => {
      const result = legalRuleListRequestSchema.safeParse({
        jurisdiction: "CMK",
        ruleKey: "istinaf_cmk_v2",
        status: "draft",
      });
      expect(result.success).toBe(true);
    });

    test("rejects invalid status", () => {
      const result = legalRuleListRequestSchema.safeParse({
        status: "invalid",
      });
      expect(result.success).toBe(false);
    });
  });

  describe("holidayListRequestSchema", () => {
    test("accepts empty params", () => {
      const result = holidayListRequestSchema.safeParse({});
      expect(result.success).toBe(true);
    });

    test("accepts year filter", () => {
      const result = holidayListRequestSchema.safeParse({
        year: 2025,
      });
      expect(result.success).toBe(true);
    });

    test("accepts type filter", () => {
      const result = holidayListRequestSchema.safeParse({
        type: "official_holiday",
      });
      expect(result.success).toBe(true);
    });

    test("rejects year out of range", () => {
      const result = holidayListRequestSchema.safeParse({
        year: 1800,
      });
      expect(result.success).toBe(false);
    });

    test("rejects invalid type", () => {
      const result = holidayListRequestSchema.safeParse({
        type: "invalid_type",
      });
      expect(result.success).toBe(false);
    });
  });
});
