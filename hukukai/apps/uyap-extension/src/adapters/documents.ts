import type {
  UyapActionResult,
  UyapAdapterAction,
  UyapTableData,
  UyapTextBlock,
} from "@hukukai/contracts";
import { buildSnapshot, extractTable, extractTextBlocks } from "../snapshot";
import type { UyapAdapter } from "./session-detector";

const DOCUMENTS_TABLE_SELECTOR = "table.evrak-tablosu, table#evrakTable, table.documents-table";
const DOCUMENT_INFO_SELECTORS = [
  ".evrak-bilgi, .document-info, [data-field]",
  "table.bilgi-tablosu tr",
];
const DOWNLOAD_LINK_SELECTOR = "a.evrak-indir, a.download-document, a[download]";

export function createDocumentsAdapter(): UyapAdapter {
  return {
    canHandlePage: () => {
      const pageType = detectPageTypeFromUrl();
      return pageType === "documents";
    },

    getPageType: () => "documents",

    extractSnapshot: () => {
      const container = document.body;
      const textBlocks: UyapTextBlock[] = extractTextBlocks(container, DOCUMENT_INFO_SELECTORS);

      const tables: UyapTableData[] = [];
      const docsTable = document.querySelector<HTMLTableElement>(DOCUMENTS_TABLE_SELECTOR);
      if (docsTable) {
        tables.push(extractTable(docsTable, "Evraklar"));
      }

      return buildSnapshot({ pageType: "documents", textBlocks, tables });
    },

    performAction: async (action: UyapAdapterAction): Promise<UyapActionResult> => {
      if (action.type === "open_document") {
        const link = findDocumentLink(action.documentId);
        if (!link) {
          return {
            ok: false,
            errorCode: "DOCUMENT_NOT_FOUND",
            reason: `Document link not found: ${action.documentId}`,
          };
        }
        link.click();
        return { ok: true, data: { documentId: action.documentId, status: "opened" } };
      }

      if (action.type === "download_document") {
        const link = findDocumentLink(action.documentId);
        if (!link) {
          return {
            ok: false,
            errorCode: "DOCUMENT_NOT_FOUND",
            reason: `Document link not found: ${action.documentId}`,
          };
        }
        const href = link.getAttribute("href") ?? "";
        link.click();
        return {
          ok: true,
          data: {
            documentId: action.documentId,
            filename: link.getAttribute("download") ?? `${action.documentId}.pdf`,
            url: href,
            status: "download_triggered",
          },
        };
      }

      return {
        ok: false,
        errorCode: "UNSUPPORTED_ACTION",
        reason: `Documents adapter does not support ${action.type}`,
      };
    },
  };
}

function findDocumentLink(documentId: string): HTMLAnchorElement | null {
  const explicit = document.querySelector<HTMLAnchorElement>(`a[data-document-id="${documentId}"]`);
  if (explicit) return explicit;

  const downloadLinks = document.querySelectorAll<HTMLAnchorElement>(DOWNLOAD_LINK_SELECTOR);
  for (const link of downloadLinks) {
    const href = link.getAttribute("href") ?? "";
    const dataId = link.getAttribute("data-document-id") ?? "";
    if (dataId === documentId || href.includes(documentId)) return link;
  }
  return null;
}

function detectPageTypeFromUrl(): string {
  const url = typeof location !== "undefined" ? location.href : "";
  const lower = url.toLowerCase();
  if (lower.includes("belge") || lower.includes("evrak")) return "documents";
  return "unknown";
}
