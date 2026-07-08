import { describe, expect, test } from "bun:test";
import { composeStaffWorkloadReport } from "./staff-workload";

describe("staff-workload report composition", () => {
  test("maps rows and computes totals", () => {
    const report = composeStaffWorkloadReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          user_id: "u1",
          display_name: "Av. Deniz Aksoy",
          role: "avukat",
          open_matters: 12,
          pending_tasks: 5,
          upcoming_hearings: 3,
          at_risk_deadlines: 2,
        },
        {
          user_id: "u2",
          display_name: "Stj. Mert Uçar",
          role: "stajyer",
          open_matters: 4,
          pending_tasks: 8,
          upcoming_hearings: 1,
          at_risk_deadlines: 0,
        },
      ],
    });

    expect(report.items).toHaveLength(2);
    expect(report.items[0].userId).toBe("u1");
    expect(report.items[0].openMatters).toBe(12);
    expect(report.totals.openMatters).toBe(16);
    expect(report.totals.pendingTasks).toBe(13);
    expect(report.totals.upcomingHearings).toBe(4);
    expect(report.totals.atRiskDeadlines).toBe(2);
  });

  test("sorts by workload (openMatters + pendingTasks) descending", () => {
    const report = composeStaffWorkloadReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          user_id: "u-light",
          display_name: "Light",
          role: "kâtip",
          open_matters: 1,
          pending_tasks: 0,
          upcoming_hearings: 0,
          at_risk_deadlines: 0,
        },
        {
          user_id: "u-heavy",
          display_name: "Heavy",
          role: "avukat",
          open_matters: 10,
          pending_tasks: 10,
          upcoming_hearings: 5,
          at_risk_deadlines: 3,
        },
      ],
    });

    expect(report.items[0].userId).toBe("u-heavy");
    expect(report.items[1].userId).toBe("u-light");
  });

  test("handles empty rows", () => {
    const report = composeStaffWorkloadReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [],
    });

    expect(report.items).toEqual([]);
    expect(report.totals).toEqual({
      openMatters: 0,
      pendingTasks: 0,
      upcomingHearings: 0,
      atRiskDeadlines: 0,
    });
  });

  test("handles string numeric values from DB", () => {
    const report = composeStaffWorkloadReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          user_id: "u1",
          display_name: "Av. Deniz",
          role: "avukat",
          open_matters: "7",
          pending_tasks: "3",
          upcoming_hearings: "2",
          at_risk_deadlines: "1",
        },
      ],
    });

    expect(report.items[0].openMatters).toBe(7);
    expect(report.totals.openMatters).toBe(7);
  });
});
