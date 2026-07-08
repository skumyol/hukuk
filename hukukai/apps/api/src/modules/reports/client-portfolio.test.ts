import { describe, expect, test } from "bun:test";
import { composeClientPortfolioReport } from "./client-portfolio";

describe("client-portfolio report composition", () => {
  test("maps rows and computes totals", () => {
    const report = composeClientPortfolioReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          client_id: "c1",
          display_name: "Kaya İnşaat A.Ş.",
          kind: "company",
          total_matters: 5,
          open_matters: 2,
          waiting_matters: 1,
          closed_matters: 2,
          total_fee_kurus: 500000,
          last_matter_title: "Alacak davası",
          last_matter_updated_at: new Date("2026-07-05T10:00:00.000Z"),
        },
        {
          client_id: "c2",
          display_name: "Ahmet Yılmaz",
          kind: "person",
          total_matters: 3,
          open_matters: 1,
          waiting_matters: 0,
          closed_matters: 2,
          total_fee_kurus: 150000,
          last_matter_title: "Tahliye davası",
          last_matter_updated_at: new Date("2026-06-20T10:00:00.000Z"),
        },
      ],
    });

    expect(report.items).toHaveLength(2);
    expect(report.items[0].clientId).toBe("c1");
    expect(report.items[0].totalMatters).toBe(5);
    expect(report.items[0].totalDeadlineKurus).toBe(500000);
    expect(report.totals.totalClients).toBe(2);
    expect(report.totals.totalMatters).toBe(8);
    expect(report.totals.openMatters).toBe(3);
  });

  test("sorts by total matters descending", () => {
    const report = composeClientPortfolioReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          client_id: "c-small",
          display_name: "Small Client",
          kind: "person",
          total_matters: 1,
          open_matters: 1,
          waiting_matters: 0,
          closed_matters: 0,
          total_fee_kurus: 0,
          last_matter_title: "Test",
          last_matter_updated_at: new Date("2026-07-01T10:00:00.000Z"),
        },
        {
          client_id: "c-big",
          display_name: "Big Client",
          kind: "company",
          total_matters: 10,
          open_matters: 5,
          waiting_matters: 3,
          closed_matters: 2,
          total_fee_kurus: 1000000,
          last_matter_title: "Major litigation",
          last_matter_updated_at: new Date("2026-07-07T10:00:00.000Z"),
        },
      ],
    });

    expect(report.items[0].clientId).toBe("c-big");
    expect(report.items[1].clientId).toBe("c-small");
  });

  test("handles empty rows", () => {
    const report = composeClientPortfolioReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [],
    });

    expect(report.items).toEqual([]);
    expect(report.totals).toEqual({
      totalClients: 0,
      totalMatters: 0,
      openMatters: 0,
    });
  });

  test("handles null last matter fields", () => {
    const report = composeClientPortfolioReport({
      generatedAt: new Date("2026-07-08T10:00:00.000Z"),
      rows: [
        {
          client_id: "c-empty",
          display_name: "No Matters Client",
          kind: "person",
          total_matters: 0,
          open_matters: 0,
          waiting_matters: 0,
          closed_matters: 0,
          total_fee_kurus: null,
          last_matter_title: null,
          last_matter_updated_at: null,
        },
      ],
    });

    expect(report.items[0].lastMatterTitle).toBeNull();
    expect(report.items[0].lastMatterUpdatedAt).toBeNull();
    expect(report.items[0].totalDeadlineKurus).toBe(0);
  });
});
