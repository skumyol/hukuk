import { describe, expect, test } from "bun:test";
import type { ExtensionMessage, HelperResponse, UyapPageSnapshot } from "@hukukai/contracts";
import { type ExtensionBridge, ExtensionPortalAutomation } from "./extension-automation";

function makeSnapshot(
  pageType: UyapPageSnapshot["pageType"],
  overrides: Partial<UyapPageSnapshot> = {},
): UyapPageSnapshot {
  return {
    source: "UYAP",
    pageType,
    url: "https://avukat.uyap.gov.tr/dosya/detay/2024/123",
    capturedAt: "2026-07-07T12:00:00.000Z",
    visibleTextBlocks: [
      { label: "Esas No", value: "2024/123 E." },
      { label: "Mahkeme", value: "İstanbul 5. Asliye Hukuk Mahkemesi" },
      { label: "Davacı", value: "Ahmet Yılmaz" },
      { label: "Davalı", value: "Mehmet Demir" },
    ],
    tables: [
      {
        title: "Safahat",
        headers: ["Tarih", "İşlem"],
        rows: [
          ["2024-03-15", "Dava açıldı"],
          ["2024-04-20", "Ön inceleme duruşması"],
        ],
      },
    ],
    ...overrides,
  };
}

function makeBridge(responses: HelperResponse[]): ExtensionBridge {
  let callIndex = 0;
  return {
    async sendMessage(_message: ExtensionMessage): Promise<HelperResponse> {
      return (
        responses[callIndex++] ?? { kind: "error", code: "NO_MORE_RESPONSES", reason: "exhausted" }
      );
    },
  };
}

describe("ExtensionPortalAutomation", () => {
  test("openSession reports active session when extension detects one", async () => {
    const bridge = makeBridge([{ kind: "session_status", active: true, pageType: "case_detail" }]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.openSession();
    expect(result.ok).toBe(true);
    expect(result.data?.status).toBe("extension_session_active");
    expect(result.data?.pageType).toBe("case_detail");
  });

  test("openSession reports inactive when no UYAP session", async () => {
    const bridge = makeBridge([{ kind: "session_status", active: false, pageType: "login" }]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.openSession();
    expect(result.ok).toBe(false);
    expect(result.data?.status).toBe("extension_session_inactive");
  });

  test("queryFile extracts case info from snapshot", async () => {
    const snapshot = makeSnapshot("case_detail");
    const bridge = makeBridge([{ kind: "snapshot", snapshot }]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.queryFile({ esasNo: "2024/123" });
    expect(result.ok).toBe(true);
    expect(result.data?.esasNo).toBe("2024/123 E.");
    expect(result.data?.davaci).toBe("Ahmet Yılmaz");
    expect(result.data?.davali).toBe("Mehmet Demir");
    expect(result.data?.mahkeme).toBe("İstanbul 5. Asliye Hukuk Mahkemesi");
    expect(result.data?.source).toBe("extension");
    expect(result.data?.safahat).toHaveLength(2);
  });

  test("listSafahat extracts safahat table from snapshot", async () => {
    const snapshot = makeSnapshot("safahat");
    const bridge = makeBridge([{ kind: "snapshot", snapshot }]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.listSafahat({});
    expect(result.ok).toBe(true);
    expect(result.data?.safahat).toHaveLength(2);
    // biome-ignore lint/correctness/noUnsafeOptionalChaining: result.data is asserted by ok=true above
    expect((result.data?.safahat as Array<{ tarih: string; islem: string }>)[0]?.tarih).toBe(
      "2024-03-15",
    );
    expect(result.data?.source).toBe("extension");
  });

  test("downloadDocument sends action and returns result", async () => {
    const bridge = makeBridge([
      {
        kind: "action_result",
        result: { ok: true, data: { filename: "doc.pdf", sha256: "abc123", byteSize: 2048 } },
      },
    ]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.downloadDocument({ documentId: "doc-001" });
    expect(result.ok).toBe(true);
    expect(result.data?.filename).toBe("doc.pdf");
  });

  test("downloadDocument requires documentId", async () => {
    const bridge = makeBridge([]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.downloadDocument({});
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("VALIDATION_ERROR");
  });

  test("confirmSend requires confirmation proof", async () => {
    const bridge = makeBridge([]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.confirmSend({});
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("CONFIRMATION_REQUIRED");
  });

  test("confirmSend sends submit action with proof", async () => {
    const bridge = makeBridge([
      { kind: "action_result", result: { ok: true, data: { receiptNo: "RCPT-001" } } },
    ]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.confirmSend({ confirmationProof: "user-confirmed" });
    expect(result.ok).toBe(true);
    expect(result.data?.receiptNo).toBe("RCPT-001");
  });

  test("handles extension connection errors gracefully", async () => {
    const bridge = makeBridge([
      { kind: "error", code: "DISCONNECTED", reason: "Helper disconnected" },
    ]);
    const automation = new ExtensionPortalAutomation(bridge);

    const result = await automation.openSession();
    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("DISCONNECTED");
    expect(result.retryable).toBe(true);
  });

  test("getLastSnapshot returns most recent snapshot", async () => {
    const snapshot = makeSnapshot("case_detail");
    const bridge = makeBridge([{ kind: "snapshot", snapshot }]);
    const automation = new ExtensionPortalAutomation(bridge);

    await automation.queryFile({});
    const last = automation.getLastSnapshot();
    expect(last).not.toBeNull();
    expect(last?.pageType).toBe("case_detail");
    expect(last?.visibleTextBlocks).toHaveLength(4);
  });
});
