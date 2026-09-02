import type {
  UyapActionResult,
  UyapAdapterAction,
  UyapPageType,
  UyapTableData,
  UyapTextBlock,
} from "@hukukai/contracts";
import { buildSnapshot, extractTable, extractTextBlocks } from "../snapshot";
import type { UyapAdapter } from "./session-detector";

const SEARCH_FORM_SELECTOR = "form#dosyaAraForm, form.dosya-ara-form";
const SEARCH_INPUT_SELECTOR = "input#esasNo, input[name='esasNo'], input.dosya-ara-input";
const SEARCH_RESULTS_TABLE_SELECTOR = "table.arama-sonuclari, table#searchResultsTable";

export function createCaseSearchAdapter(): UyapAdapter {
  return {
    canHandlePage: () => detectPageTypeFromUrl() === "case_search",

    getPageType: () => "case_search" as UyapPageType,

    extractSnapshot: () => {
      const container = document.body;
      const textBlocks: UyapTextBlock[] = extractTextBlocks(container, [
        ".arama-bilgi, .search-info",
      ]);

      const tables: UyapTableData[] = [];
      const resultsTable = document.querySelector<HTMLTableElement>(SEARCH_RESULTS_TABLE_SELECTOR);
      if (resultsTable) {
        tables.push(extractTable(resultsTable, "Arama Sonuçları"));
      }

      return buildSnapshot({ pageType: "case_search", textBlocks, tables });
    },

    performAction: async (action: UyapAdapterAction): Promise<UyapActionResult> => {
      if (action.type !== "search_case") {
        return {
          ok: false,
          errorCode: "UNSUPPORTED_ACTION",
          reason: `Case search adapter does not support ${action.type}`,
        };
      }

      const form = document.querySelector<HTMLFormElement>(SEARCH_FORM_SELECTOR);
      const input = document.querySelector<HTMLInputElement>(SEARCH_INPUT_SELECTOR);

      if (!form || !input) {
        return {
          ok: false,
          errorCode: "ELEMENT_NOT_FOUND",
          reason: "Search form or input not found on page",
        };
      }

      input.value = action.caseNumber;
      input.dispatchEvent(new Event("input", { bubbles: true }));

      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));

      return {
        ok: true,
        data: { caseNumber: action.caseNumber, status: "search_submitted" },
      };
    },
  };
}

function detectPageTypeFromUrl(): UyapPageType {
  const url = typeof location !== "undefined" ? location.href : "";
  const lower = url.toLowerCase();
  if (lower.includes("dosya") && lower.includes("ara")) return "case_search";
  return "unknown";
}
