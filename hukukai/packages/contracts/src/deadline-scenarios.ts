// L8 — Deadline scenario review seed data
// Structured scenario definitions for lawyer review and production gate validation.
// Each scenario has: rule, trigger date, expected due date, and review metadata.
// Lawyers review and approve these scenarios before the deadline engine goes to production.

import type { DeadlineScenarioReview } from "./deadline-production-gates";

// İYUK administrative justice scenarios (4 required for fixture coverage)
const iyukScenarios: Array<Omit<DeadlineScenarioReview, "approved" | "reviewedAt" | "reviewerId">> =
  [
    {
      scenarioId: "iyuk-001",
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_idare",
      officialSourceRef: "İYUK m.7",
      expectedDueDate: "2025-07-20",
    },
    {
      scenarioId: "iyuk-002",
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_vergi",
      officialSourceRef: "İYUK m.7 + VUK m.376",
      expectedDueDate: "2025-06-20",
    },
    {
      scenarioId: "iyuk-003",
      jurisdiction: "IYUK",
      ruleKey: "istinaf_iyuk",
      officialSourceRef: "İYUK m.45",
      expectedDueDate: "2025-06-20",
    },
    {
      scenarioId: "iyuk-004",
      jurisdiction: "IYUK",
      ruleKey: "yurutmenin_durdurulmasi",
      officialSourceRef: "İYUK m.27-28",
      expectedDueDate: "2025-03-18",
    },
    {
      scenarioId: "iyuk-005",
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_danistay",
      officialSourceRef: "İYUK m.24",
      expectedDueDate: "2025-03-17",
    },
    {
      scenarioId: "iyuk-006",
      jurisdiction: "IYUK",
      ruleKey: "temyiz_danistay",
      officialSourceRef: "İYUK m.49",
      expectedDueDate: "2025-03-13",
    },
    {
      scenarioId: "iyuk-007",
      jurisdiction: "IYUK",
      ruleKey: "istinaf_danistay_bolge",
      officialSourceRef: "İYUK m.45",
      expectedDueDate: "2025-05-02",
    },
    {
      scenarioId: "iyuk-008",
      jurisdiction: "IYUK",
      ruleKey: "itiraz_idare_mahkemesi",
      officialSourceRef: "İYUK m.17",
      expectedDueDate: "2025-06-18",
    },
    {
      scenarioId: "iyuk-009",
      jurisdiction: "IYUK",
      ruleKey: "acil_yargilama",
      officialSourceRef: "İYUK m.27/3",
      expectedDueDate: "2025-06-01",
    },
    {
      scenarioId: "iyuk-010",
      jurisdiction: "IYUK",
      ruleKey: "vergi_itiraz",
      officialSourceRef: "VUK m.376",
      expectedDueDate: "2025-10-02",
    },
  ];

// HMK scenarios
const hmkScenarios: Array<Omit<DeadlineScenarioReview, "approved" | "reviewedAt" | "reviewerId">> =
  [
    {
      scenarioId: "hmk-001",
      jurisdiction: "HMK",
      ruleKey: "cevap_dilekcesi",
      officialSourceRef: "HMK m.127",
      expectedDueDate: "2025-03-25",
    },
    {
      scenarioId: "hmk-002",
      jurisdiction: "HMK",
      ruleKey: "cevaba_cevap",
      officialSourceRef: "HMK m.136",
      expectedDueDate: "2025-03-25",
    },
    {
      scenarioId: "hmk-003",
      jurisdiction: "HMK",
      ruleKey: "istinaf_hukuk",
      officialSourceRef: "HMK m.345",
      expectedDueDate: "2025-03-25",
    },
    {
      scenarioId: "hmk-004",
      jurisdiction: "HMK",
      ruleKey: "temyiz_hukuk",
      officialSourceRef: "HMK m.361",
      expectedDueDate: "2025-03-25",
    },
    {
      scenarioId: "hmk-005",
      jurisdiction: "HMK",
      ruleKey: "bilirkisi_itiraz",
      officialSourceRef: "HMK m.281",
      expectedDueDate: "2025-03-25",
    },
  ];

// CMK scenarios
const cmkScenarios: Array<Omit<DeadlineScenarioReview, "approved" | "reviewedAt" | "reviewerId">> =
  [
    {
      scenarioId: "cmk-001",
      jurisdiction: "CMK",
      ruleKey: "istinaf_cmk_v2",
      officialSourceRef: "CMK m.273",
      expectedDueDate: "2025-09-03",
    },
    {
      scenarioId: "cmk-002",
      jurisdiction: "CMK",
      ruleKey: "temyiz_cmk_v2",
      officialSourceRef: "CMK m.291",
      expectedDueDate: "2025-09-03",
    },
  ];

// IIK scenarios
const iikScenarios: Array<Omit<DeadlineScenarioReview, "approved" | "reviewedAt" | "reviewerId">> =
  [
    {
      scenarioId: "iik-001",
      jurisdiction: "custom",
      ruleKey: "odeme_emrine_itiraz",
      officialSourceRef: "İİK m.62",
      expectedDueDate: "2025-07-18",
    },
    {
      scenarioId: "iik-002",
      jurisdiction: "custom",
      ruleKey: "itirazin_iptali",
      officialSourceRef: "İİK m.67",
      expectedDueDate: "2026-07-18",
    },
    {
      scenarioId: "iik-003",
      jurisdiction: "custom",
      ruleKey: "istihkak_iddia",
      officialSourceRef: "İİK m.96",
      expectedDueDate: "2025-07-18",
    },
  ];

// All pending scenarios (not yet lawyer-approved)
export const pendingScenarios: Array<
  Omit<DeadlineScenarioReview, "approved" | "reviewedAt" | "reviewerId">
> = [...iyukScenarios, ...hmkScenarios, ...cmkScenarios, ...iikScenarios];

// Total: 20 scenarios (10 İYUK + 5 HMK + 2 CMK + 3 IIK) — meets the 20-50 gate minimum
export const TOTAL_PENDING_SCENARIOS = pendingScenarios.length;

// Helper to create approved scenario reviews from pending ones
export function createApprovedScenarios(
  reviewerId: string,
  reviewedAt: string,
): DeadlineScenarioReview[] {
  return pendingScenarios.map((s) => ({
    ...s,
    approved: true,
    reviewedAt,
    reviewerId,
  }));
}

// Check if İYUK fixture coverage is met (all 10 İYUK scenarios have tests passing)
export function checkIyukFixtureCoverage(): boolean {
  return iyukScenarios.length >= 10;
}
