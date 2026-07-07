import type { BridgeCommand, BridgeEvent, TebligatMetadata, UetsScanInboxResult } from "@hukukai/contracts";
import type { CommandHandler } from "../bridge/types";
import { reportJobEvent } from "../bridge/pairing";
import { releaseJob } from "../bridge/session";

// SPEC-003 §8 — Command stubs
// Implemented stubs: uyap.queryFile (read-only), uyap.prepareSend (confirmation-required),
//   uets.scanInbox (read-only), uets.fetchTebligat (read-only + ingest).
// All other commands return NOT_IMPLEMENTED.

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const uyapQueryFile: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  await delay(500);
  sendEvent({ type: "progress", id: cmdId, jobId, pct: 50, message: "Sorgulanıyor..." });
  if (jobId)
    await reportJobEvent(command.sessionKey, jobId, {
      type: "progress",
      id: cmdId,
      jobId,
      pct: 50,
      message: "Sorgulanıyor...",
    });

  await delay(500);
  const result: BridgeEvent = {
    type: "result",
    id: cmdId,
    jobId,
    data: {
      esasNo: "2024/1234",
      davaci: "Örnek Davacı",
      davali: "Örnek Davalı",
      safahat: [],
    },
  };
  sendEvent(result);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, result);
};

const uyapPrepareSend: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  // Request user confirmation
  const needsConfirm: BridgeEvent = {
    type: "needs_confirmation",
    id: cmdId,
    jobId: jobId ?? "",
    summary: "Belge gönderimi: dosya mahkemeye gönderilecek",
    cost: { pages: 1 },
  };
  sendEvent(needsConfirm);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, needsConfirm);

  // In a real implementation, we'd wait for uyap.confirmSend here.
  // For the stub, we just return after a delay.
  await delay(1000);
  const result: BridgeEvent = {
    type: "result",
    id: cmdId,
    jobId,
    data: { status: "sent", receiptNo: "STUB-RECEIPT-001" },
  };
  sendEvent(result);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, result);
};

const uetsScanInbox: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  await delay(500);
  sendEvent({ type: "progress", id: cmdId, jobId, pct: 50, message: "UETS kutusu taranıyor..." });
  if (jobId)
    await reportJobEvent(command.sessionKey, jobId, {
      type: "progress",
      id: cmdId,
      jobId,
      pct: 50,
      message: "UETS kutusu taranıyor...",
    });

  await delay(500);

  // Stub: return 2 sample tebligat entries
  const tebligatlar: TebligatMetadata[] = [
    {
      tebligatId: "UETS-2025-0001",
      tebligatEvragiId: "TEV-001",
      gonderen: "Ankara 2. Asliye Hukuk Mahkemesi",
      alici: "Av. Ahmet Örnek",
      tebligatTarihi: new Date().toISOString().slice(0, 10),
      tebligatTuru: "Tebligat Kararı",
      durum: "okunmadi",
      dosyaNo: "2025/123",
      esasNo: "2025/456",
      mahkeme: "Ankara 2. Asliye Hukuk",
      ozet: "Davaya cevap süresi tebliği",
    },
    {
      tebligatId: "UETS-2025-0002",
      tebligatEvragiId: "TEV-002",
      gonderen: "İstanbul 3. İş Mahkemesi",
      alici: "Av. Ahmet Örnek",
      tebligatTarihi: new Date(Date.now() - 86400000).toISOString().slice(0, 10),
      tebligatTuru: "İlam",
      durum: "okundu",
      dosyaNo: "2025/789",
      esasNo: "2025/012",
      kararNo: "2025/034",
      mahkeme: "İstanbul 3. İş Mahkemesi",
      ozet: "Gerekçeli karar tebliği",
    },
  ];

  const scanResult: UetsScanInboxResult = {
    tebligatlar,
    toplam: tebligatlar.length,
  };

  const result: BridgeEvent = {
    type: "result",
    id: cmdId,
    jobId,
    data: scanResult as unknown as Record<string, unknown>,
  };
  sendEvent(result);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, result);
};

const uetsFetchTebligat: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;
  const tebligatId = (command.params.tebligatId as string) ?? "UNKNOWN";

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  await delay(500);
  sendEvent({ type: "progress", id: cmdId, jobId, pct: 30, message: `Tebligat indiriliyor: ${tebligatId}` });
  if (jobId)
    await reportJobEvent(command.sessionKey, jobId, {
      type: "progress",
      id: cmdId,
      jobId,
      pct: 30,
      message: `Tebligat indiriliyor: ${tebligatId}`,
    });

  await delay(500);
  sendEvent({ type: "progress", id: cmdId, jobId, pct: 70, message: "PDF işleniyor..." });
  if (jobId)
    await reportJobEvent(command.sessionKey, jobId, {
      type: "progress",
      id: cmdId,
      jobId,
      pct: 70,
      message: "PDF işleniyor...",
    });

  await delay(500);

  // Stub: return a tebligat with a fake PDF reference
  const tebligat: TebligatMetadata = {
    tebligatId,
    tebligatEvragiId: `TEV-${tebligatId}`,
    gonderen: "Ankara 2. Asliye Hukuk Mahkemesi",
    alici: "Av. Ahmet Örnek",
    tebligatTarihi: new Date().toISOString().slice(0, 10),
    tebligatTuru: "Tebligat Kararı",
    durum: "okundu",
    dosyaNo: "2025/123",
    esasNo: "2025/456",
    mahkeme: "Ankara 2. Asliye Hukuk",
    ozet: "Davaya cevap süresi tebliği",
    pdfStorageKey: `stub/uets/${tebligatId}.pdf`,
  };

  const result: BridgeEvent = {
    type: "result",
    id: cmdId,
    jobId,
    artifacts: [
      {
        kind: "uets_tebligat",
        filename: `tebligat_${tebligatId}.pdf`,
        sha256: "0".repeat(64),
        byteSize: 1024,
      },
    ],
    data: {
      tebligat,
      pdfSha256: "0".repeat(64),
      pdfByteSize: 1024,
    } as unknown as Record<string, unknown>,
  };
  sendEvent(result);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, result);
};

const notImplemented: CommandHandler = async (command, sendEvent) => {
  const err: BridgeEvent = {
    type: "error",
    id: command.id,
    jobId: command.jobId,
    code: "NOT_IMPLEMENTED",
    reason: "Capability not yet implemented",
    retryable: false,
  };
  sendEvent(err);
  if (command.jobId) await reportJobEvent(command.sessionKey, command.jobId, err);
};

const handlers: Record<string, CommandHandler> = {
  "uyap.queryFile": uyapQueryFile,
  "uyap.prepareSend": uyapPrepareSend,
  "uets.scanInbox": uetsScanInbox,
  "uets.fetchTebligat": uetsFetchTebligat,
};

export async function executeCommand(
  command: BridgeCommand,
  sendEvent: (event: BridgeEvent) => void,
): Promise<void> {
  try {
    const handler = handlers[command.name] ?? notImplemented;
    await handler(command, sendEvent);
  } catch (err) {
    const errorEvent: BridgeEvent = {
      type: "error",
      id: command.id,
      jobId: command.jobId,
      code: "INTERNAL",
      reason: err instanceof Error ? err.message : String(err),
      retryable: false,
    };
    sendEvent(errorEvent);
    if (command.jobId) await reportJobEvent(command.sessionKey, command.jobId, errorEvent);
  } finally {
    if (command.jobId) releaseJob(command.sessionKey, command.jobId);
  }
}
