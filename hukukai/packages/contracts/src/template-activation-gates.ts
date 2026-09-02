import type { TemplateReviewMetadata } from "./index";

type TemplateStatus =
  | "draft_internal"
  | "lawyer_review_pending"
  | "lawyer_reviewed"
  | "active"
  | "deprecated"
  | "archived";

export type TemplateActivationGateInput = {
  name: string;
  tenantId: string | null;
  status: TemplateStatus;
  lawyerReviewed: boolean;
  reviewingLawyer?: TemplateReviewMetadata | Record<string, unknown> | null;
};

const ACTIVE_SAMPLE_MIN = 3;
const ACTIVE_SAMPLE_MAX = 5;

function asReviewMetadata(
  value: TemplateActivationGateInput["reviewingLawyer"],
): Partial<TemplateReviewMetadata> | null {
  if (!value || typeof value !== "object") return null;
  return value as Partial<TemplateReviewMetadata>;
}

function hasText(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function hasTextArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(hasText);
}

export function validateTemplateActivationGate(input: TemplateActivationGateInput): string[] {
  const errors: string[] = [];
  const reviewRequired =
    input.status === "lawyer_reviewed" || input.status === "active" || input.lawyerReviewed;
  const metadata = asReviewMetadata(input.reviewingLawyer);

  if (!reviewRequired) return errors;

  if (!metadata) {
    return [`${input.name}: reviewingLawyer metadata is required for reviewed/active templates`];
  }

  if (!hasText(metadata.name)) errors.push(`${input.name}: reviewing lawyer name is required`);
  if (!hasText(metadata.baroSicilNo) && !hasText(metadata.internalReviewerId)) {
    errors.push(
      `${input.name}: reviewing lawyer bar registration number or internal ID is required`,
    );
  }
  if (!hasText(metadata.reviewDate)) errors.push(`${input.name}: review date is required`);
  if (typeof metadata.version !== "number" || metadata.version < 1) {
    errors.push(`${input.name}: reviewed template version is required`);
  }
  if (!hasText(metadata.scope)) errors.push(`${input.name}: approval scope is required`);
  if (!hasTextArray(metadata.legalSources)) {
    errors.push(`${input.name}: official/legal source references are required`);
  }
  if (!hasTextArray(metadata.approvedAiSections)) {
    errors.push(`${input.name}: approved AI-draftable sections are required`);
  }
  if (!hasTextArray(metadata.approvedNeverAiFields)) {
    errors.push(`${input.name}: approved never-AI fields are required`);
  }
  if (metadata.exportGateApproval !== true) {
    errors.push(`${input.name}: export gate approval must be true`);
  }
  if (!hasText(metadata.changeNote)) errors.push(`${input.name}: review change note is required`);

  if (input.status !== "active") return errors;

  const approvedSamples = (metadata.sampleReviews ?? []).filter(
    (sample) =>
      sample.anonymized === true && sample.approved === true && hasText(sample.reviewedAt),
  );
  if (approvedSamples.length < ACTIVE_SAMPLE_MIN || approvedSamples.length > ACTIVE_SAMPLE_MAX) {
    errors.push(
      `${input.name}: active system templates require 3-5 anonymized approved sample reviews`,
    );
  }
  if (metadata.validatorTestsPassed !== true) {
    errors.push(`${input.name}: active templates require validator test approval`);
  }
  if (metadata.uyapExportTested !== true) {
    errors.push(`${input.name}: active templates require UYAP/export format test approval`);
  }

  return errors;
}
