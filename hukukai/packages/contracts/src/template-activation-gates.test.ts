import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { TemplateReviewMetadata } from "./index";
import { validateTemplateActivationGate } from "./template-activation-gates";

const validReview: TemplateReviewMetadata = {
  name: "Av. Test Reviewer",
  baroSicilNo: "12345",
  reviewDate: "2026-07-07T00:00:00.000Z",
  version: 1,
  scope: "MVP system template legal-content, field, risk, and export-gate review",
  legalSources: ["HMK m.119"],
  changeNote: "Initial legal review for activation gate test.",
  approvedAiSections: ["explanations", "legal_grounds", "result_request"],
  approvedNeverAiFields: ["court", "parties", "claim_value", "signature"],
  exportGateApproval: true,
};

describe("validateTemplateActivationGate", () => {
  test("allows draft and pending templates without legal-review metadata", () => {
    expect(
      validateTemplateActivationGate({
        name: "Genel Dava Dilekçesi",
        tenantId: null,
        status: "lawyer_review_pending",
        lawyerReviewed: false,
      }),
    ).toEqual([]);
  });

  test("rejects lawyer-reviewed templates without reviewing lawyer metadata", () => {
    const errors = validateTemplateActivationGate({
      name: "Genel Dava Dilekçesi",
      tenantId: null,
      status: "lawyer_reviewed",
      lawyerReviewed: true,
    });

    expect(errors).toContain(
      "Genel Dava Dilekçesi: reviewingLawyer metadata is required for reviewed/active templates",
    );
  });

  test("rejects active templates without 3-5 approved anonymized sample reviews and test gates", () => {
    const errors = validateTemplateActivationGate({
      name: "Genel Dava Dilekçesi",
      tenantId: null,
      status: "active",
      lawyerReviewed: true,
      reviewingLawyer: validReview,
    });

    expect(errors).toContain(
      "Genel Dava Dilekçesi: active system templates require 3-5 anonymized approved sample reviews",
    );
    expect(errors).toContain(
      "Genel Dava Dilekçesi: active templates require validator test approval",
    );
    expect(errors).toContain(
      "Genel Dava Dilekçesi: active templates require UYAP/export format test approval",
    );
  });

  test("accepts active templates only with reviewer metadata, tests, and 3-5 approved samples", () => {
    const errors = validateTemplateActivationGate({
      name: "Cevap Dilekçesi",
      tenantId: null,
      status: "active",
      lawyerReviewed: true,
      reviewingLawyer: {
        ...validReview,
        validatorTestsPassed: true,
        uyapExportTested: true,
        sampleReviews: [1, 2, 3].map((n) => ({
          sampleId: `cevap-${n}`,
          anonymized: true,
          approved: true,
          reviewedAt: "2026-07-07T00:00:00.000Z",
        })),
      },
    });

    expect(errors).toEqual([]);
  });
});

describe("SPEC-014 MVP source samples", () => {
  test("genel dava seed is present but still lacks a real petition-body source", () => {
    const seedPath = join(import.meta.dir, "template-seeds", "genel_dava.json");
    const seed = JSON.parse(readFileSync(seedPath, "utf8")) as {
      sourceAnalysis: { sourcesWithPetitionBody: number };
    };

    expect(seed.sourceAnalysis.sourcesWithPetitionBody).toBe(0);
  });
});
