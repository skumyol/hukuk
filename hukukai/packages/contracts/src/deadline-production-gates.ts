export type DeadlineScenarioReview = {
  scenarioId: string;
  jurisdiction: "HMK" | "CMK" | "IYUK" | "IIK" | "custom";
  ruleKey: string;
  approved: boolean;
  reviewedAt: string;
  reviewerId: string;
  officialSourceRef: string;
  expectedDueDate: string;
};

export type DeadlineProductionGateInput = {
  officialSourceValidation: boolean;
  iyukAdministrativeJusticeFixtures: boolean;
  lawyerApprovedScenarios: DeadlineScenarioReview[];
};

const MIN_LAWYER_APPROVED_SCENARIOS = 20;
const MAX_LAWYER_APPROVED_SCENARIOS = 50;

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function validateDeadlineProductionGate(input: DeadlineProductionGateInput): string[] {
  const errors: string[] = [];

  if (input.officialSourceValidation !== true) {
    errors.push("SPEC-013: official-source validation is required before production legal use");
  }

  if (input.iyukAdministrativeJusticeFixtures !== true) {
    errors.push("SPEC-013: İYUK administrative-justice fixture coverage is required");
  }

  const approvedScenarios = input.lawyerApprovedScenarios.filter(
    (scenario) =>
      scenario.approved === true &&
      hasText(scenario.scenarioId) &&
      hasText(scenario.ruleKey) &&
      hasText(scenario.reviewedAt) &&
      hasText(scenario.reviewerId) &&
      hasText(scenario.officialSourceRef) &&
      hasText(scenario.expectedDueDate),
  );

  if (
    approvedScenarios.length < MIN_LAWYER_APPROVED_SCENARIOS ||
    approvedScenarios.length > MAX_LAWYER_APPROVED_SCENARIOS
  ) {
    errors.push("SPEC-013: production legal use requires 20-50 complete lawyer-approved scenarios");
  }

  return errors;
}
