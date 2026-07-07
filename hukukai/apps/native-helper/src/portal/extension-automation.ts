import type {
  UyapPageSnapshot,
  UyapPageType,
  UyapAdapterAction,
  UyapActionResult,
  HelperResponse,
} from "@hukukai/contracts";
import type { PortalAutomation, PortalActionResult } from "./automation";

export type ExtensionBridge = {
  sendMessage(message: import("@hukukai/contracts").ExtensionMessage): Promise<HelperResponse>;
};

export class ExtensionPortalAutomation implements PortalAutomation {
  mode = "extension" as const;

  private lastSnapshot: UyapPageSnapshot | null = null;

  constructor(private readonly bridge: ExtensionBridge) {}

  async openSession(): Promise<PortalActionResult> {
    const response = await this.bridge.sendMessage({ kind: "detect_session" });

    if (response.kind === "session_status") {
      return {
        ok: response.active,
        data: {
          status: response.active ? "extension_session_active" : "extension_session_inactive",
          pageType: response.pageType,
          message: response.active
            ? "UYAP portal session detected via browser extension."
            : "No active UYAP session detected. Please log in to UYAP in your browser.",
        },
      };
    }

    if (response.kind === "error") {
      return {
        ok: false,
        errorCode: response.code,
        reason: response.reason,
        retryable: response.code === "TIMEOUT" || response.code === "DISCONNECTED",
      };
    }

    return {
      ok: false,
      errorCode: "UNEXPECTED_RESPONSE",
      reason: `Expected session_status, got ${response.kind}`,
    };
  }

  async queryFile(params: Record<string, unknown>): Promise<PortalActionResult> {
    const response = await this.bridge.sendMessage({
      kind: "get_snapshot",
      pageType: "case_detail",
    });

    if (response.kind === "snapshot") {
      this.lastSnapshot = response.snapshot;
      return snapshotToQueryResult(response.snapshot, params);
    }

    return errorFromResponse(response);
  }

  async listSafahat(_params: Record<string, unknown>): Promise<PortalActionResult> {
    const response = await this.bridge.sendMessage({
      kind: "get_snapshot",
      pageType: "safahat",
    });

    if (response.kind === "snapshot") {
      this.lastSnapshot = response.snapshot;
      return snapshotToSafahatResult(response.snapshot);
    }

    return errorFromResponse(response);
  }

  async downloadDocument(params: Record<string, unknown>): Promise<PortalActionResult> {
    const documentId = typeof params.documentId === "string" ? params.documentId : "";
    if (!documentId) {
      return {
        ok: false,
        errorCode: "VALIDATION_ERROR",
        reason: "documentId is required",
        retryable: false,
      };
    }

    const action: UyapAdapterAction = { type: "download_document", documentId };
    const response = await this.bridge.sendMessage({ kind: "perform_action", action });

    if (response.kind === "action_result") {
      return actionResultToPortalResult(response.result, "download_document");
    }

    return errorFromResponse(response);
  }

  async prepareSend(params: Record<string, unknown>): Promise<PortalActionResult> {
    const fileRef = typeof params.fileRef === "string" ? params.fileRef : "";
    if (!fileRef) {
      return {
        ok: false,
        errorCode: "VALIDATION_ERROR",
        reason: "fileRef is required",
        retryable: false,
      };
    }

    const action: UyapAdapterAction = { type: "upload_file", fileRef };
    const response = await this.bridge.sendMessage({ kind: "perform_action", action });

    if (response.kind === "action_result") {
      return actionResultToPortalResult(response.result, "upload_file");
    }

    return errorFromResponse(response);
  }

  async confirmSend(params: Record<string, unknown>): Promise<PortalActionResult> {
    if (typeof params.confirmationProof !== "string" || params.confirmationProof.trim() === "") {
      return {
        ok: false,
        errorCode: "CONFIRMATION_REQUIRED",
        reason: "confirmationProof is required",
        retryable: false,
      };
    }

    const action: UyapAdapterAction = { type: "submit_after_user_confirmation" };
    const response = await this.bridge.sendMessage({ kind: "perform_action", action });

    if (response.kind === "action_result") {
      return actionResultToPortalResult(response.result, "submit");
    }

    return errorFromResponse(response);
  }

  getLastSnapshot(): UyapPageSnapshot | null {
    return this.lastSnapshot;
  }
}

function snapshotToQueryResult(
  snapshot: UyapPageSnapshot,
  params: Record<string, unknown>,
): PortalActionResult {
  const textBlocks = snapshot.visibleTextBlocks;
  const findBlock = (label: string) =>
    textBlocks.find((b) => b.label.toLowerCase().includes(label.toLowerCase()));

  return {
    ok: true,
    data: {
      esasNo: findBlock("Esas No")?.value ?? findBlock("Dosya No")?.value ?? params.esasNo ?? "",
      davaci: findBlock("Davacı")?.value ?? "",
      davali: findBlock("Davalı")?.value ?? "",
      mahkeme: findBlock("Mahkeme")?.value ?? "",
      safahat: snapshot.tables.find((t) => t.title === "Safahat")?.rows ?? [],
      source: "extension",
      snapshotUrl: snapshot.url,
    },
  };
}

function snapshotToSafahatResult(snapshot: UyapPageSnapshot): PortalActionResult {
  const safahatTable = snapshot.tables.find((t) => t.title === "Safahat");
  return {
    ok: true,
    data: {
      safahat: safahatTable?.rows.map((row) => ({
        tarih: row[0] ?? "",
        islem: row[1] ?? "",
      })) ?? [],
      source: "extension",
    },
  };
}

function actionResultToPortalResult(
  result: UyapActionResult,
  actionType: string,
): PortalActionResult {
  return {
    ok: result.ok,
    data: result.data,
    errorCode: result.errorCode,
    reason: result.reason,
    retryable: result.ok ? undefined : false,
  };
}

function errorFromResponse(response: HelperResponse): PortalActionResult {
  if (response.kind === "error") {
    return {
      ok: false,
      errorCode: response.code,
      reason: response.reason,
      retryable: response.code === "TIMEOUT" || response.code === "DISCONNECTED",
    };
  }
  return {
    ok: false,
    errorCode: "UNEXPECTED_RESPONSE",
    reason: `Expected snapshot or action_result, got ${response.kind}`,
  };
}
