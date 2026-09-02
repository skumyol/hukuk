import type {
  UyapActionResult,
  UyapAdapterAction,
  UyapTableData,
  UyapTextBlock,
} from "@hukukai/contracts";
import { buildSnapshot, extractTextBlocks } from "../snapshot";
import type { UyapAdapter } from "./session-detector";

const UPLOAD_FORM_SELECTOR = "form#evrakYukleForm, form.evrak-yukle-form, form.upload-form";
const FILE_INPUT_SELECTOR = "input[type='file'], input#dosyaInput, input.evrak-yukle-input";
const SUBMIT_BUTTON_SELECTOR = "button[type='submit'], button#gonderBtn, button.evrak-gonder-btn";
const CONFIRMATION_TEXT_SELECTOR = ".onay-mesaji, .confirmation-message, .uyari";

export function createSubmissionAdapter(): UyapAdapter {
  return {
    canHandlePage: () => {
      const pageType = detectPageTypeFromUrl();
      return pageType === "document_upload";
    },

    getPageType: () => "document_upload",

    extractSnapshot: () => {
      const container = document.body;
      const textBlocks: UyapTextBlock[] = extractTextBlocks(container, [
        UPLOAD_FORM_SELECTOR,
        CONFIRMATION_TEXT_SELECTOR,
      ]);

      const tables: UyapTableData[] = [];

      return buildSnapshot({ pageType: "document_upload", textBlocks, tables });
    },

    performAction: async (action: UyapAdapterAction): Promise<UyapActionResult> => {
      if (action.type === "upload_file") {
        const fileInput = document.querySelector<HTMLInputElement>(FILE_INPUT_SELECTOR);
        const form = document.querySelector<HTMLFormElement>(UPLOAD_FORM_SELECTOR);

        if (!fileInput || !form) {
          return {
            ok: false,
            errorCode: "ELEMENT_NOT_FOUND",
            reason: "Upload form or file input not found",
          };
        }

        return {
          ok: true,
          data: {
            fileRef: action.fileRef,
            status: "ready_for_upload",
            message: "File reference received. User must select file in browser dialog.",
          },
        };
      }

      if (action.type === "submit_after_user_confirmation") {
        const submitBtn = document.querySelector<HTMLButtonElement>(SUBMIT_BUTTON_SELECTOR);
        if (!submitBtn) {
          return { ok: false, errorCode: "ELEMENT_NOT_FOUND", reason: "Submit button not found" };
        }

        if (submitBtn.disabled) {
          return {
            ok: false,
            errorCode: "SUBMIT_DISABLED",
            reason: "Submit button is disabled — file may not be selected yet",
          };
        }

        submitBtn.click();

        const confirmationEl = document.querySelector(CONFIRMATION_TEXT_SELECTOR);
        const receiptNo = confirmationEl?.textContent?.match(
          /(?:Dekont|Makbuz)\s*(?:No[:\s]*)?(\S+)/i,
        )?.[1];

        return {
          ok: true,
          data: {
            status: "submitted",
            receiptNo: receiptNo ?? "UNKNOWN",
          },
        };
      }

      return {
        ok: false,
        errorCode: "UNSUPPORTED_ACTION",
        reason: `Submission adapter does not support ${action.type}`,
      };
    },
  };
}

function detectPageTypeFromUrl(): string {
  const url = typeof location !== "undefined" ? location.href : "";
  const lower = url.toLowerCase();
  if (lower.includes("yukle") || lower.includes("gonder")) return "document_upload";
  return "unknown";
}
