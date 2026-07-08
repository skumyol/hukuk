import { describe, expect, test } from "bun:test";
import { composeReportsOverview } from "./overview";

describe("reports.overview composition", () => {
  test("maps aggregate database rows into the Slice 6 reporting contract", () => {
    const generatedAt = new Date("2026-07-07T12:00:00.000Z");
    const backupAt = new Date("2026-07-07T06:00:00.000Z");

    const report = composeReportsOverview({
      generatedAt,
      matterStatusRows: [
        { status: "open", count: "4" },
        { status: "waiting", count: 2 },
        { status: "closed", count: 10 },
      ],
      deadlines: {
        atRiskRows: [{ count: 3 }],
        needsReviewRows: [{ count: "5" }],
        overdueRows: [{ count: 1 }],
      },
      uyap: {
        awaitingRows: [{ count: 2 }],
        failedRows: [{ count: "1" }],
      },
      financeRows: [
        {
          fee_kurus: "250000",
          expense_kurus: 10000,
          collection_kurus: 120000,
          adjustment_kurus: 5000,
          reversal_kurus: 0,
          net_kurus: "145000",
        },
      ],
      compliance: {
        activeRetentionRows: [{ count: 7 }],
        pendingComplianceJobRows: [{ count: "2" }],
        lastBackupRows: [{ occurred_at: backupAt }],
        lastRestoreDrillRows: [{ occurred_at: "2026-07-06T06:00:00.000Z" }],
      },
    });

    expect(report).toEqual({
      generatedAt: "2026-07-07T12:00:00.000Z",
      matters: { open: 4, waiting: 2, closed: 10, archived: 0 },
      deadlines: { atRisk: 3, needsReview: 5, overdue: 1 },
      uyap: { awaitingConfirmation: 2, failed: 1 },
      finance: {
        currency: "TRY",
        feeKurus: 250000,
        expenseKurus: 10000,
        collectionKurus: 120000,
        adjustmentKurus: 5000,
        reversalKurus: 0,
        netKurus: 145000,
      },
      compliance: {
        activeRetentionPolicies: 7,
        pendingComplianceJobs: 2,
        lastBackupAt: "2026-07-07T06:00:00.000Z",
        lastRestoreDrillAt: "2026-07-06T06:00:00.000Z",
      },
    });
  });

  test("returns zeroed reporting sections when aggregates are empty", () => {
    const report = composeReportsOverview({
      generatedAt: new Date("2026-07-07T12:00:00.000Z"),
      matterStatusRows: [],
      deadlines: { atRiskRows: [], needsReviewRows: [], overdueRows: [] },
      uyap: { awaitingRows: [], failedRows: [] },
      financeRows: [],
      compliance: {
        activeRetentionRows: [],
        pendingComplianceJobRows: [],
        lastBackupRows: [],
        lastRestoreDrillRows: [],
      },
    });

    expect(report.matters).toEqual({ open: 0, waiting: 0, closed: 0, archived: 0 });
    expect(report.finance.netKurus).toBe(0);
    expect(report.compliance.lastBackupAt).toBeNull();
    expect(report.compliance.lastRestoreDrillAt).toBeNull();
  });
});
