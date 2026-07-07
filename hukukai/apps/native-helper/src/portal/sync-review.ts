import { createHash } from "node:crypto";
import type { UyapPageSnapshot, UyapSyncDiff, UyapSyncReview } from "@hukukai/contracts";

export type LocalMatterData = {
  matterId: string;
  esasNo?: string;
  kararNo?: string;
  davaci?: string;
  davali?: string;
  mahkeme?: string;
  openedOn?: string;
  courtStatus?: string;
  hearingDates?: string[];
};

export function buildSyncDiff(
  snapshot: UyapPageSnapshot,
  local: LocalMatterData | null,
): UyapSyncDiff[] {
  const diffs: UyapSyncDiff[] = [];
  const textBlocks = snapshot.visibleTextBlocks;
  const findBlock = (label: string) =>
    textBlocks.find((b) => b.label.toLowerCase().includes(label.toLowerCase()));

  const uyapEsasNo = findBlock("Esas No")?.value ?? findBlock("Dosya No")?.value ?? "";
  const uyapKararNo = findBlock("Karar No")?.value ?? "";
  const uyapDavaci = findBlock("Davacı")?.value ?? "";
  const uyapDavali = findBlock("Davalı")?.value ?? "";
  const uyapMahkeme = findBlock("Mahkeme")?.value ?? "";
  const uyapOpenedOn = normalizeUyapDate(
    findBlock("Açılış Tarihi")?.value ?? findBlock("Acilis Tarihi")?.value ?? "",
  );
  const uyapCourtStatus = findBlock("Durum")?.value ?? "";

  const compareField = (field: string, uyapValue: string, localValue: string | undefined) => {
    if (!uyapValue) return;
    if (!localValue) {
      diffs.push({ field, uyapValue, localValue: null, action: "add" });
    } else if (uyapValue !== localValue) {
      diffs.push({ field, uyapValue, localValue, action: "update" });
    }
  };

  compareField("esasNo", uyapEsasNo, local?.esasNo);
  compareField("kararNo", uyapKararNo, local?.kararNo);
  compareField("davaci", uyapDavaci, local?.davaci);
  compareField("davali", uyapDavali, local?.davali);
  compareField("mahkeme", uyapMahkeme, local?.mahkeme);
  compareField("openedOn", uyapOpenedOn, local?.openedOn);
  compareField("courtStatus", uyapCourtStatus, local?.courtStatus);

  const hearingsTable = snapshot.tables.find((t) => t.title === "Duruşmalar");
  if (hearingsTable && hearingsTable.rows.length > 0) {
    const localHearingDates = local?.hearingDates ?? [];
    for (const row of hearingsTable.rows) {
      const date = row[0];
      const time = row[1];
      if (!date) continue;
      if (!localHearingDates.includes(date)) {
        const uyapValue = time ? `${date} ${time}` : date;
        diffs.push({ field: `hearing:${date}`, uyapValue, localValue: null, action: "add" });
      }
    }
  }

  return diffs;
}

export function createSyncReview(
  snapshot: UyapPageSnapshot,
  local: LocalMatterData | null,
): UyapSyncReview {
  const diffs = buildSyncDiff(snapshot, local);
  return {
    id: syncReviewId(snapshot, local?.matterId ?? null),
    snapshot,
    matterId: local?.matterId ?? null,
    diffs,
    status: diffs.length === 0 ? "auto_applied" : "pending_review",
  };
}

export function syncReviewId(snapshot: UyapPageSnapshot, matterId: string | null): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        matterId,
        pageType: snapshot.pageType,
        url: snapshot.url,
        capturedAt: snapshot.capturedAt,
      }),
    )
    .digest("hex");
}

export function parseUyapHearingDateTime(value: string): Date {
  const trimmed = value.trim();
  const isoLike = trimmed.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2})?)?/);
  if (isoLike) return new Date(`${isoLike[1]}T${isoLike[2] ?? "09:00"}:00.000Z`);

  const turkishDate = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})(?:\s+(\d{2}:\d{2}))?/);
  if (turkishDate) {
    const [, day, month, year, time] = turkishDate;
    return new Date(`${year}-${month}-${day}T${time ?? "09:00"}:00.000Z`);
  }

  return new Date(Number.NaN);
}

function normalizeUyapDate(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const isoLike = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoLike) return isoLike[1];
  const turkishDate = trimmed.match(/^(\d{2})\.(\d{2})\.(\d{4})/);
  if (turkishDate) {
    const [, day, month, year] = turkishDate;
    return `${year}-${month}-${day}`;
  }
  return trimmed;
}
