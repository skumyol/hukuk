import { describe, expect, test } from "bun:test";
import {
  validateDeadlineProductionGate,
  type DeadlineScenarioReview,
} from "./deadline-production-gates";

function scenario(
  n: number,
  jurisdiction: DeadlineScenarioReview["jurisdiction"] = "HMK",
): DeadlineScenarioReview {
  return {
    scenarioId: `scenario-${n}`,
    jurisdiction,
    ruleKey: jurisdiction === "IYUK" ? "iptal_davasi_idare" : "istinaf_hukuk",
    approved: true,
    reviewedAt: "2026-07-07T00:00:00.000Z",
    reviewerId: "avukat-1",
    officialSourceRef: jurisdiction === "IYUK" ? "İYUK m.7/m.8" : "HMK m.345",
    expectedDueDate: "2026-08-01",
  };
}

describe("validateDeadlineProductionGate", () => {
  test("rejects the current lawyer-draft state for production legal use", () => {
    const errors = validateDeadlineProductionGate({
      officialSourceValidation: false,
      iyukAdministrativeJusticeFixtures: false,
      lawyerApprovedScenarios: [],
    });

    expect(errors).toContain(
      "SPEC-013: official-source validation is required before production legal use",
    );
    expect(errors).toContain("SPEC-013: İYUK administrative-justice fixture coverage is required");
    expect(errors).toContain(
      "SPEC-013: production legal use requires 20-50 complete lawyer-approved scenarios",
    );
  });

  test("accepts production gate only with official sources, İYUK fixtures, and 20-50 scenarios", () => {
    const scenarios = Array.from({ length: 20 }, (_, index) =>
      scenario(index + 1, index < 4 ? "IYUK" : "HMK"),
    );

    const errors = validateDeadlineProductionGate({
      officialSourceValidation: true,
      iyukAdministrativeJusticeFixtures: true,
      lawyerApprovedScenarios: scenarios,
    });

    expect(errors).toEqual([]);
  });

  test("ignores incomplete or unapproved scenarios when counting the 20-50 gate", () => {
    const scenarios = Array.from({ length: 20 }, (_, index) => scenario(index + 1));
    scenarios[0] = { ...scenarios[0], approved: false };
    scenarios[1] = { ...scenarios[1], officialSourceRef: "" };

    const errors = validateDeadlineProductionGate({
      officialSourceValidation: true,
      iyukAdministrativeJusticeFixtures: true,
      lawyerApprovedScenarios: scenarios,
    });

    expect(errors).toContain(
      "SPEC-013: production legal use requires 20-50 complete lawyer-approved scenarios",
    );
  });
});
