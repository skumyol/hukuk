export type PortalAutomationMode = "stub" | "manual" | "extension";

export type PortalActionResult = {
  ok: boolean;
  data?: Record<string, unknown>;
  errorCode?: string;
  reason?: string;
  retryable?: boolean;
};

export type PortalAutomation = {
  mode: PortalAutomationMode;
  openSession(): Promise<PortalActionResult>;
  queryFile(params: Record<string, unknown>): Promise<PortalActionResult>;
  listSafahat(params: Record<string, unknown>): Promise<PortalActionResult>;
  downloadDocument(params: Record<string, unknown>): Promise<PortalActionResult>;
  prepareSend(params: Record<string, unknown>): Promise<PortalActionResult>;
  confirmSend(params: Record<string, unknown>): Promise<PortalActionResult>;
};

type OpenUrl = (url: string) => Promise<void>;

const UYAP_AVUKAT_PORTAL_URL = "https://avukat.uyap.gov.tr/";

async function defaultOpenUrl(url: string): Promise<void> {
  const command =
    process.platform === "darwin"
      ? ["open", url]
      : process.platform === "win32"
        ? ["cmd", "/c", "start", "", url]
        : ["xdg-open", url];
  const proc = Bun.spawn(command, { stdout: "ignore", stderr: "ignore" });
  await proc.exited;
}

export class StubPortalAutomation implements PortalAutomation {
  mode: PortalAutomationMode = "stub";

  async openSession(): Promise<PortalActionResult> {
    return {
      ok: true,
      data: {
        status: "stub_session",
        portalUrl: UYAP_AVUKAT_PORTAL_URL,
        message: "UYAP portal session is stubbed in this helper build.",
      },
    };
  }

  async queryFile(params: Record<string, unknown>): Promise<PortalActionResult> {
    return {
      ok: true,
      data: {
        esasNo: typeof params.esasNo === "string" ? params.esasNo : "2024/1234",
        davaci: "Örnek Davacı",
        davali: "Örnek Davalı",
        safahat: [],
        source: "stub",
      },
    };
  }

  async listSafahat(): Promise<PortalActionResult> {
    return {
      ok: true,
      data: {
        safahat: [
          {
            tarih: new Date().toISOString().slice(0, 10),
            islem: "Stub safahat kaydı",
          },
        ],
        source: "stub",
      },
    };
  }

  async downloadDocument(params: Record<string, unknown>): Promise<PortalActionResult> {
    const documentId = typeof params.documentId === "string" ? params.documentId : "stub-document";
    return {
      ok: true,
      data: {
        artifacts: [
          {
            kind: "uyap_document",
            filename: `${documentId}.pdf`,
            sha256: "0".repeat(64),
            byteSize: 1024,
          },
        ],
        storageKey: `stub/uyap/${documentId}.pdf`,
        source: "stub",
      },
    };
  }

  async prepareSend(): Promise<PortalActionResult> {
    return {
      ok: true,
      data: {
        summary: "Belge gönderimi: dosya mahkemeye gönderilecek",
        cost: { pages: 1 },
        source: "stub",
      },
    };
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
    return {
      ok: true,
      data: { status: "sent_stub", receiptNo: "STUB-RECEIPT-001" },
    };
  }
}

export class ManualPortalAutomation implements PortalAutomation {
  mode: PortalAutomationMode = "manual";

  constructor(private readonly openUrl: OpenUrl = defaultOpenUrl) {}

  async openSession(): Promise<PortalActionResult> {
    await this.openUrl(UYAP_AVUKAT_PORTAL_URL);
    return {
      ok: true,
      data: {
        status: "user_action_required",
        portalUrl: UYAP_AVUKAT_PORTAL_URL,
        message: "UYAP Avukat Portal opened. User must authenticate in their own browser session.",
      },
    };
  }

  async queryFile(): Promise<PortalActionResult> {
    return portalAutomationDisabled("uyap.queryFile");
  }

  async listSafahat(): Promise<PortalActionResult> {
    return portalAutomationDisabled("uyap.listSafahat");
  }

  async downloadDocument(): Promise<PortalActionResult> {
    return portalAutomationDisabled("uyap.downloadDocument");
  }

  async prepareSend(): Promise<PortalActionResult> {
    return portalAutomationDisabled("uyap.prepareSend");
  }

  async confirmSend(): Promise<PortalActionResult> {
    return portalAutomationDisabled("uyap.confirmSend");
  }
}

function portalAutomationDisabled(command: string): PortalActionResult {
  return {
    ok: false,
    errorCode: "PORTAL_AUTOMATION_DISABLED",
    reason: `${command} requires real UYAP portal automation, which is not enabled in this helper build`,
    retryable: false,
  };
}

export function createPortalAutomation(): PortalAutomation {
  const mode = process.env.HUKUKAI_HELPER_PORTAL_MODE;
  if (mode === "manual") return new ManualPortalAutomation();
  if (mode === "extension") {
    // ExtensionPortalAutomation requires a bridge to the browser extension.
    // The bridge is set up separately when the native messaging host starts.
    // For now, return a stub that will be replaced at runtime.
    return new StubPortalAutomation();
  }
  return new StubPortalAutomation();
}
