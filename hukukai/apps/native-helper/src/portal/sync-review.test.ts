import { describe, expect, test } from "bun:test";
import type { UyapPageSnapshot } from "@hukukai/contracts";
import {
  buildSyncDiff,
  createSyncReview,
  type LocalMatterData,
  parseUyapHearingDateTime,
} from "./sync-review";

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

describe("sync-review", () => {
  test("buildSyncDiff returns add diffs when local matter is null", () => {
    const snapshot = makeSnapshot();
    const diffs = buildSyncDiff(snapshot, null);

    expect(diffs.length).toBeGreaterThan(0);
    expect(diffs.find((d) => d.field === "esasNo")?.action).toBe("add");
    expect(diffs.find((d) => d.field === "davaci")?.action).toBe("add");
  });

  test("buildSyncDiff returns noop when local matches UYAP", () => {
    const snapshot = makeSnapshot();
    const local: LocalMatterData = {
      matterId: "matter-1",
      esasNo: "2024/123 E.",
      kararNo: "2024/456 K.",
      davaci: "Ahmet Yılmaz",
      davali: "Mehmet Demir",
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
      openedOn: "2024-07-02",
      courtStatus: "Açık",
      hearingDates: ["2024-09-12"],
    };

    const diffs = buildSyncDiff(snapshot, local);
    expect(diffs).toHaveLength(0);
  });

  test("buildSyncDiff returns update when fields differ", () => {
    const snapshot = makeSnapshot();
    const local: LocalMatterData = {
      matterId: "matter-1",
      esasNo: "2024/123 E.",
      davaci: "Ahmet Yılmaz",
      davali: "Eski Davalı",
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
    };

    const diffs = buildSyncDiff(snapshot, local);
    const davaliDiff = diffs.find((d) => d.field === "davali");
    expect(davaliDiff?.action).toBe("update");
    expect(davaliDiff?.uyapValue).toBe("Mehmet Demir");
    expect(davaliDiff?.localValue).toBe("Eski Davalı");
  });

  test("buildSyncDiff adds new hearing dates not in local", () => {
    const snapshot = makeSnapshot();
    const local: LocalMatterData = {
      matterId: "matter-1",
      esasNo: "2024/123 E.",
      davaci: "Ahmet Yılmaz",
      davali: "Mehmet Demir",
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
      hearingDates: [],
    };

    const diffs = buildSyncDiff(snapshot, local);
    const hearingDiff = diffs.find((d) => d.field === "hearing:2024-09-12");
    expect(hearingDiff?.action).toBe("add");
    expect(hearingDiff?.uyapValue).toBe("2024-09-12 10:00");
  });

  test("buildSyncDiff includes richer safe court file metadata", () => {
    const snapshot = makeSnapshot();
    const diffs = buildSyncDiff(snapshot, {
      matterId: "matter-1",
      hearingDates: ["2024-09-12"],
    });

    expect(diffs.find((d) => d.field === "kararNo")?.uyapValue).toBe("2024/456 K.");
    expect(diffs.find((d) => d.field === "openedOn")?.uyapValue).toBe("2024-07-02");
    expect(diffs.find((d) => d.field === "courtStatus")?.uyapValue).toBe("Açık");
  });

  test("createSyncReview returns auto_applied when no diffs", () => {
    const snapshot = makeSnapshot();
    const local: LocalMatterData = {
      matterId: "matter-1",
      esasNo: "2024/123 E.",
      kararNo: "2024/456 K.",
      davaci: "Ahmet Yılmaz",
      davali: "Mehmet Demir",
      mahkeme: "İstanbul 5. Asliye Hukuk Mahkemesi",
      openedOn: "2024-07-02",
      courtStatus: "Açık",
      hearingDates: ["2024-09-12"],
    };

    const review = createSyncReview(snapshot, local);
    expect(review.status).toBe("auto_applied");
    expect(review.diffs).toHaveLength(0);
  });

  test("createSyncReview returns pending_review when diffs exist", () => {
    const snapshot = makeSnapshot();
    const review = createSyncReview(snapshot, null);
    expect(review.id).toHaveLength(64);
    expect(review.status).toBe("pending_review");
    expect(review.diffs.length).toBeGreaterThan(0);
  });

  test("createSyncReview uses a stable id for the same snapshot and matter", () => {
    const snapshot = makeSnapshot();
    const local: LocalMatterData = {
      matterId: "matter-1",
      hearingDates: [],
    };

    expect(createSyncReview(snapshot, local).id).toBe(createSyncReview(snapshot, local).id);
  });

  test("parseUyapHearingDateTime preserves time and defaults legacy date-only values", () => {
    expect(parseUyapHearingDateTime("2024-09-12 10:00").toISOString()).toBe(
      "2024-09-12T10:00:00.000Z",
    );
    expect(parseUyapHearingDateTime("12.09.2024 14:30").toISOString()).toBe(
      "2024-09-12T14:30:00.000Z",
    );
    expect(parseUyapHearingDateTime("2024-09-12").toISOString()).toBe("2024-09-12T09:00:00.000Z");
  });
});
