import { describe, expect, test } from "bun:test";
import { composeDeadlineRiskReport } from "./deadline-risk";

const NOW = new Date("2026-07-08T10:00:00.000Z");

describe("deadline-risk report composition", () => {
  test("classifies deadlines into correct risk bands", () => {
    const report = composeDeadlineRiskReport(
      {
        generatedAt: NOW,
        rows: [
          {
            id: "d1",
            label: "İstinaf süresi (overdue — earlier today)",
            matter_id: "m1",
            matter_title: "Kaya İnşaat / Alacak",
            due_at: new Date("2026-07-08T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: null,
          },
          {
            id: "d2",
            label: "Bugün süresi (today — later today)",
            matter_id: "m2",
            matter_title: "Eren Tekstil / Tazminat",
            due_at: new Date("2026-07-08T17:00:00.000Z"),
            source: "UYAP",
            confirmation: "needs_review",
            completed_at: null,
          },
          {
            id: "d3",
            label: "Yarın süresi (t1)",
            matter_id: "m3",
            matter_title: "Acar Lojistik / İş davası",
            due_at: new Date("2026-07-09T08:00:00.000Z"),
            source: "UETS",
            confirmation: "needs_review",
            completed_at: null,
          },
          {
            id: "d4",
            label: "T-3 süresi",
            matter_id: "m4",
            matter_title: "Demir Ltd. / İcra",
            due_at: new Date("2026-07-11T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: null,
          },
          {
            id: "d5",
            label: "T-7 süresi",
            matter_id: "m5",
            matter_title: "Yıldız / Tahliye",
            due_at: new Date("2026-07-15T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: null,
          },
          {
            id: "d6",
            label: "Tamamlandı",
            matter_id: "m6",
            matter_title: "Yılmaz / Tahliye",
            due_at: new Date("2026-07-01T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: new Date("2026-07-01T08:00:00.000Z"),
          },
        ],
      },
      NOW,
    );

    expect(report.summary.overdue).toBe(1);
    expect(report.summary.today).toBe(1);
    expect(report.summary.t1).toBe(1);
    expect(report.summary.t3).toBe(1);
    expect(report.summary.t7).toBe(1);
    expect(report.summary.normal).toBe(1);
    expect(report.items).toHaveLength(6);
    expect(report.items[0].band).toBe("overdue");
    expect(report.items[1].band).toBe("today");
    expect(report.items[2].band).toBe("t1");
  });

  test("sorts items by band priority then due date", () => {
    const report = composeDeadlineRiskReport(
      {
        generatedAt: NOW,
        rows: [
          {
            id: "d-late",
            label: "Normal",
            matter_id: "m1",
            matter_title: "M1",
            due_at: new Date("2026-07-20T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: null,
          },
          {
            id: "d-overdue",
            label: "Overdue",
            matter_id: "m2",
            matter_title: "M2",
            due_at: new Date("2026-07-05T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: null,
          },
        ],
      },
      NOW,
    );

    expect(report.items[0].id).toBe("d-overdue");
    expect(report.items[1].id).toBe("d-late");
  });

  test("handles empty rows", () => {
    const report = composeDeadlineRiskReport(
      { generatedAt: NOW, rows: [] },
      NOW,
    );

    expect(report.summary).toEqual({
      overdue: 0,
      today: 0,
      t1: 0,
      t3: 0,
      t7: 0,
      normal: 0,
    });
    expect(report.items).toEqual([]);
  });

  test("completed deadlines are always normal band", () => {
    const report = composeDeadlineRiskReport(
      {
        generatedAt: NOW,
        rows: [
          {
            id: "d1",
            label: "Completed overdue",
            matter_id: "m1",
            matter_title: "M1",
            due_at: new Date("2026-07-01T08:00:00.000Z"),
            source: "manual",
            confirmation: "confirmed",
            completed_at: new Date("2026-07-01T08:00:00.000Z"),
          },
        ],
      },
      NOW,
    );

    expect(report.items[0].band).toBe("normal");
    expect(report.items[0].completed).toBe(true);
    expect(report.summary.normal).toBe(1);
    expect(report.summary.overdue).toBe(0);
  });
});
