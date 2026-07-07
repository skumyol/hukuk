import type { UyapPageSnapshot, UyapTextBlock, UyapTableData } from "@hukukai/contracts";
import { buildSnapshot, extractTable, extractTextBlocks } from "../snapshot";
import type { UyapAdapter } from "./session-detector";

const HEARINGS_TABLE_SELECTOR = "table.durusma-tablosu, table#durusmaTable, table.hearings-table";
const HEARING_INFO_SELECTORS = [
  ".durusma-bilgi, .hearing-info, [data-field]",
  "table.bilgi-tablosu tr",
];

export function createHearingsAdapter(): UyapAdapter {
  return {
    canHandlePage: () => {
      const pageType = detectPageTypeFromUrl();
      return pageType === "hearings";
    },

    getPageType: () => "hearings",

    extractSnapshot: () => {
      const container = document.body;
      const textBlocks: UyapTextBlock[] = extractTextBlocks(container, HEARING_INFO_SELECTORS);

      const tables: UyapTableData[] = [];
      const hearingsTable = document.querySelector<HTMLTableElement>(HEARINGS_TABLE_SELECTOR);
      if (hearingsTable) {
        tables.push(extractTable(hearingsTable, "Duruşmalar"));
      }

      return buildSnapshot({ pageType: "hearings", textBlocks, tables });
    },
  };
}

function detectPageTypeFromUrl(): string {
  const url = typeof location !== "undefined" ? location.href : "";
  const lower = url.toLowerCase();
  if (lower.includes("durusma") || lower.includes("oturma")) return "hearings";
  return "unknown";
}
