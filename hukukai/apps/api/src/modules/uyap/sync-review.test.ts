import { describe, expect, test } from "bun:test";
import type { UyapPageSnapshot } from "@hukukai/contracts";
import { buildUyapSyncDiff, parseUyapHearingDateTime } from "./sync-review";

function makeSnapshot(overrides: Partial<UyapPageSnapshot> = {}): UyapPageSnapshot {
  return {
    source: "UYAP",
    pageType: "case_detail",
    url: "https://avukat.uyap.gov.tr/dosya/detay/2024/123",
    capturedAt: "2026-07-07T12:00:00.000Z",
    visibleTextBlocks: [
      { label: "Esas No", value: "2024/123 E." },
      { label: "Karar No", value: "2024/456 K." },
      { label: "Mahkeme", value: "İstanbul 5. Asliye Hukuk Mahkemesi" },
      { label: "Açılış Tarihi", value: "02.07.2024" },
      { label: "Durum", value: "Açık" },
      { label: "Davacı", value: "Ahmet Yılmaz" },
      { label: "Davalı", value: "Mehmet Demir" },
    ],
    tables: [
      {
        title: "Duruşmalar",
        headers: ["Tarih", "Saat", "Durum"],
        rows: [["2024-09-12", "10:00", "Bekliyor"]],
      },
    ],
    ...overrides,
  };
}

describe("api uyap sync-review helpers", () => {
  test("buildUyapSyncDiff includes safe court file metadata and hearing time", () => {
    const diffs = buildUyapSyncDiff(makeSnapshot(), {
      matterId: "matter-1",
      hearingDates: [],
    });

    expect(diffs.find((diff) => diff.field === "esasNo")?.uyapValue).toBe("2024/123 E.");
    expect(diffs.find((diff) => diff.field === "kararNo")?.uyapValue).toBe("2024/456 K.");
    expect(diffs.find((diff) => diff.field === "openedOn")?.uyapValue).toBe("2024-07-02");
    expect(diffs.find((diff) => diff.field === "courtStatus")?.uyapValue).toBe("Açık");
    expect(diffs.find((diff) => diff.field === "hearing:2024-09-12")?.uyapValue).toBe(
      "2024-09-12 10:00",
    );
  });

  test("buildUyapSyncDiff returns no diff for matching local metadata", () => {
    const diffs = buildUyapSyncDiff(makeSnapshot(), {
      matterId: "matter-1",
      esasNo: "2024/123 E.",
      kararNo: "2024/456 K.",
      davaci: "Ahmet Yılmaz",
      davali: "Mehmet Demir",
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
      openedOn: "2024-07-02",
      courtStatus: "Açık",
      hearingDates: ["2024-09-12"],
    });

    expect(diffs).toHaveLength(0);
  });

  test("parseUyapHearingDateTime supports current and legacy values", () => {
    expect(parseUyapHearingDateTime("2024-09-12 10:00").toISOString()).toBe(
      "2024-09-12T10:00:00.000Z",
    );
    expect(parseUyapHearingDateTime("12.09.2024 14:30").toISOString()).toBe(
      "2024-09-12T14:30:00.000Z",
    );
    expect(parseUyapHearingDateTime("2024-09-12").toISOString()).toBe("2024-09-12T09:00:00.000Z");
  });
});
