import { describe, expect, test } from "bun:test";
import { composeDashboardSummary } from "./dashboard-summary";

const now = new Date("2026-07-02T09:00:00.000Z");

describe("dashboard.summary composition", () => {
  test("maps DB aggregate rows into the shared dashboard contract", () => {
    const summary = composeDashboardSummary({
      openMatterRows: [{ count: 2 }],
      hearingTodayRows: [{ count: "1" }],
      atRiskDeadlineRows: [{ count: 3 }],
      awaitingUyapRows: [{ count: 1 }],
      recentMatterRows: [
        {
          id: "matter-1",
          tenant_id: "tenant-1",
          client_id: "client-1",
          title: "Kaya İnşaat / Alacak",
          kind: "litigation",
          status: "open",
          owner_user_id: null,
          opened_on: "2026-07-01",
          reference_code: "REF-1",
          created_at: now,
          updated_at: now,
        },
      ],
      recentJobRows: [
        {
          id: "job-1",
          tenant_id: "tenant-1",
          matter_id: "matter-1",
          kind: "uyap_document_send",
          status: "awaiting_user",
          requires_user_confirmation: true,
          attempts: 0,
          error: null,
          dead_letter: false,
          created_at: now,
          updated_at: now,
        },
      ],
      deadlineQueueRows: [
        {
          id: "deadline-1",
          label: "İstinaf süresi",
          due_at: now,
          confirmation: "needs_review",
          source: "uyap",
        },
      ],
      jobQueueRows: [
        {
          id: "job-1",
          kind: "uyap_document_send",
          status: "awaiting_user",
          attempts: 0,
        },
      ],
    });

    expect(summary.metrics).toEqual([
      { label: "Açık dava", value: "2" },
      { label: "Bugünkü duruşma", value: "1" },
      { label: "Riskli süre", value: "3" },
      { label: "Onay bekleyen UYAP işi", value: "1" },
    ]);
    expect(summary.recentMatters[0]?.tenantId).toBe("tenant-1");
    expect(summary.jobs[0]?.requiresUserConfirmation).toBe(true);
    expect(summary.workQueue.map((item) => item.id)).toEqual(["deadline:deadline-1", "job:job-1"]);
  });
});
