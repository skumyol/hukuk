import type { UyapPageSnapshot, UyapPageType, UyapTextBlock, UyapTableData } from "@hukukai/contracts";
import { buildSnapshot, extractTable, extractTextBlocks } from "../snapshot";
import type { UyapAdapter } from "./session-detector";

const CASE_DETAIL_SELECTORS = [
  ".dosya-bilgi, .case-info, [data-field]",
  "dl.dosya-detay > div",
  "table.bilgi-tablosu tr",
];

const SAFAHAT_TABLE_SELECTOR = "table.safahat-tablosu, table#safahatTable";
const DURUSMA_TABLE_SELECTOR = "table.durusma-tablosu, table#durusmaTable";

export function createCaseDetailAdapter(): UyapAdapter {
  return {
    canHandlePage: () => {
      const pageType = detectPageTypeFromUrl();
      return pageType === "case_detail" || pageType === "safahat" || pageType === "hearings";
    },

    getPageType: () => detectPageTypeFromUrl(),

    extractSnapshot: () => {
      const pageType = detectPageTypeFromUrl();
      const container = document.body;

      const textBlocks: UyapTextBlock[] = extractTextBlocks(container, CASE_DETAIL_SELECTORS);

      const tables: UyapTableData[] = [];

      const sahaftaTable = document.querySelector<HTMLTableElement>(SAFAHAT_TABLE_SELECTOR);
      if (sahaftaTable) {
        tables.push(extractTable(sahaftaTable, "Safahat"));
      }

      const durusmaTable = document.querySelector<HTMLTableElement>(DURUSMA_TABLE_SELECTOR);
      if (durusmaTable) {
        tables.push(extractTable(durusmaTable, "Duruşmalar"));
      }

      return buildSnapshot({ pageType, textBlocks, tables });
    },
  };
}

function detectPageTypeFromUrl(): UyapPageType {
  const url = typeof location !== "undefined" ? location.href : "";
  const lower = url.toLowerCase();
  if (lower.includes("safahat")) return "safahat";
  if (lower.includes("durusma") || lower.includes("oturma")) return "hearings";
  if (lower.includes("dosya") && lower.includes("detay")) return "case_detail";
  return "unknown";
}
