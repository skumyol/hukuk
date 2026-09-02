import type {
  HelperResponse,
  UyapActionResult,
  UyapAdapterAction,
  UyapPageSnapshot,
} from "@hukukai/contracts";
import { createCaseDetailAdapter } from "../adapters/case-detail";
import { createCaseSearchAdapter } from "../adapters/case-search";
import { createDocumentsAdapter } from "../adapters/documents";
import { createHearingsAdapter } from "../adapters/hearings";
import { createSessionDetector, type UyapAdapter } from "../adapters/session-detector";
import { createSubmissionAdapter } from "../adapters/submission";
import { sendToHelper } from "../native-messaging";

const adapters: UyapAdapter[] = [
  createCaseDetailAdapter(),
  createCaseSearchAdapter(),
  createHearingsAdapter(),
  createDocumentsAdapter(),
  createSubmissionAdapter(),
  createSessionDetector(),
];

function selectAdapter(): UyapAdapter {
  for (const adapter of adapters) {
    if (adapter.canHandlePage()) return adapter;
  }
  return createSessionDetector();
}

async function syncCurrentPage(): Promise<void> {
  const adapter = selectAdapter();
  const snapshot = adapter.extractSnapshot();

  const response = await sendToHelper({
    kind: "get_snapshot",
    pageType: snapshot.pageType,
    snapshot,
  });

  if (response.kind === "action_result") {
    console.log("[HukukAI] Snapshot accepted by helper:", response.result.ok);
  } else if (response.kind === "snapshot") {
    console.log("[HukukAI] Snapshot fetched from helper:", response.snapshot.pageType);
  } else if (response.kind === "error") {
    console.error("[HukukAI] Helper error:", response.code, response.reason);
  }
}

async function performAction(action: UyapAdapterAction): Promise<UyapActionResult> {
  const adapter = selectAdapter();
  if (!adapter.performAction) {
    return {
      ok: false,
      errorCode: "NO_ACTION_HANDLER",
      reason: `Adapter for ${adapter.getPageType()} does not support actions`,
    };
  }
  return adapter.performAction(action);
}

if (typeof window !== "undefined") {
  window.addEventListener("hukukai:sync", () => {
    syncCurrentPage().catch((err) => console.error("[HukukAI] Sync failed:", err));
  });

  window.addEventListener("hukukai:action", ((
    event: CustomEvent<{ action: UyapAdapterAction }>,
  ) => {
    performAction(event.detail.action).catch((err) =>
      console.error("[HukukAI] Action failed:", err),
    );
  }) as EventListener);

  console.log("[HukukAI] Content script loaded on", location.href);
}

export type { HelperResponse, UyapActionResult, UyapAdapterAction, UyapPageSnapshot };
export { adapters, performAction, selectAdapter, syncCurrentPage };
