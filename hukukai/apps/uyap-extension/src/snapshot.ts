import type {
  UyapPageSnapshot,
  UyapPageType,
  UyapTableData,
  UyapTextBlock,
} from "@hukukai/contracts";

export type SnapshotResult = {
  snapshot: UyapPageSnapshot;
};

export function buildSnapshot(params: {
  pageType: UyapPageType;
  textBlocks: UyapTextBlock[];
  tables: UyapTableData[];
}): UyapPageSnapshot {
  return {
    source: "UYAP",
    pageType: params.pageType,
    url: typeof location !== "undefined" ? location.href : "",
    capturedAt: new Date().toISOString(),
    visibleTextBlocks: params.textBlocks,
    tables: params.tables,
  };
}

export function extractTextBlocks(container: Element, selectors: string[]): UyapTextBlock[] {
  const blocks: UyapTextBlock[] = [];
  for (const selector of selectors) {
    const elements = container.querySelectorAll(selector);
    for (const el of elements) {
      const label =
        el.getAttribute("data-label") ||
        el.querySelector("label, .label, th")?.textContent?.trim() ||
        "";
      const value =
        el.querySelector("span, .value, td")?.textContent?.trim() || el.textContent?.trim() || "";
      if (label && value) {
        blocks.push({ label, value: value.replace(/\s+/g, " ").trim() });
      }
    }
  }
  return blocks;
}

export function extractTable(tableEl: HTMLTableElement, title: string): UyapTableData {
  const headers: string[] = [];
  const headerRow = tableEl.querySelector("thead tr");
  if (headerRow) {
    for (const th of headerRow.querySelectorAll("th")) {
      headers.push(th.textContent?.trim() ?? "");
    }
  }

  const rows: string[][] = [];
  const bodyRows = tableEl.querySelectorAll("tbody tr");
  for (const row of bodyRows) {
    const cells: string[] = [];
    for (const td of row.querySelectorAll("td")) {
      cells.push(td.textContent?.trim()?.replace(/\s+/g, " ") ?? "");
    }
    if (cells.length > 0) rows.push(cells);
  }

  return { title, headers, rows };
}

export function detectPageType(url: string): UyapPageType {
  const lower = url.toLowerCase();
  if (lower.includes("login") || lower.includes("giris")) return "login";
  if (lower.includes("dosya") && lower.includes("detay")) return "case_detail";
  if (lower.includes("dosya") && lower.includes("ara")) return "case_search";
  if (lower.includes("durusma") || lower.includes("oturma")) return "hearings";
  if (lower.includes("belge") || lower.includes("evrak")) return "documents";
  if (lower.includes("safahat")) return "safahat";
  if (lower.includes("yukle") || lower.includes("gonder")) return "document_upload";
  if (lower.includes("anasayfa") || lower.includes("dashboard")) return "dashboard";
  return "unknown";
}
