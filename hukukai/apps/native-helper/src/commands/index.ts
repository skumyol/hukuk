import type {
  ArtifactRef,
  BridgeCommand,
  BridgeEvent,
  TebligatMetadata,
  UetsScanInboxResult,
} from "@hukukai/contracts";
import { type ArtifactBytes, uploadArtifactToStorage } from "../artifact/promotion";
import type { LocalAuditLog } from "../audit/local-log";
import { reportJobEvent } from "../bridge/pairing";
import { releaseJob } from "../bridge/session";
import type { CommandHandler } from "../bridge/types";
import { createPortalAutomation, type PortalActionResult } from "../portal/automation";

// SPEC-003 §8 — Command stubs
// Implemented stubs: uyap.queryFile (read-only), uyap.prepareSend (confirmation-required),
//   uets.scanInbox (read-only), uets.fetchTebligat (read-only + ingest).
// All other commands return NOT_IMPLEMENTED.

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

const portalAutomation = createPortalAutomation();

function resultToEvent(
  cmdId: string,
  jobId: string | undefined,
  result: PortalActionResult,
): BridgeEvent {
  if (!result.ok) {
    return {
      type: "error",
      id: cmdId,
      jobId,
      code: result.errorCode ?? "PORTAL_AUTOMATION_FAILED",
      reason: result.reason ?? "Portal automation failed",
      retryable: result.retryable ?? false,
    };
  }
  const artifacts = Array.isArray(result.data?.artifacts)
    ? (result.data.artifacts as ArtifactRef[])
    : undefined;
  return {
    type: "result",
    id: cmdId,
    jobId,
    artifacts,
    data: result.data,
  };
}

async function sendAndReport(
  sessionKey: string,
  jobId: string | undefined,
  event: BridgeEvent,
  sendEvent: (event: BridgeEvent) => void,
): Promise<void> {
  sendEvent(event);
  if (jobId) await reportJobEvent(sessionKey, jobId, event);
}

const uyapOpenSession: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  await sendAndReport(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId }, sendEvent);
  const result = await portalAutomation.openSession();
  await sendAndReport(command.sessionKey, jobId, resultToEvent(cmdId, jobId, result), sendEvent);
};

const uyapQueryFile: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  await sendAndReport(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId }, sendEvent);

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
  const result = await portalAutomation.queryFile(command.params);
  await sendAndReport(command.sessionKey, jobId, resultToEvent(cmdId, jobId, result), sendEvent);
};

const uyapListSafahat: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  await sendAndReport(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId }, sendEvent);
  const result = await portalAutomation.listSafahat(command.params);
  await sendAndReport(command.sessionKey, jobId, resultToEvent(cmdId, jobId, result), sendEvent);
};

const uyapDownloadDocument: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  await sendAndReport(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId }, sendEvent);
  const result = await portalAutomation.downloadDocument(command.params);
  await sendAndReport(command.sessionKey, jobId, resultToEvent(cmdId, jobId, result), sendEvent);
};

const uyapPrepareSend: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  const prepared = await portalAutomation.prepareSend(command.params);
  if (!prepared.ok) {
    await sendAndReport(
      command.sessionKey,
      jobId,
      resultToEvent(cmdId, jobId, prepared),
      sendEvent,
    );
    return;
  }

  // Request user confirmation
  const needsConfirm: BridgeEvent = {
    type: "needs_confirmation",
    id: cmdId,
    jobId: jobId ?? "",
    summary:
      typeof prepared.data?.summary === "string"
        ? prepared.data.summary
        : "Belge gönderimi: dosya mahkemeye gönderilecek",
    cost:
      prepared.data?.cost && typeof prepared.data.cost === "object"
        ? (prepared.data.cost as Record<string, unknown>)
        : undefined,
  };
  sendEvent(needsConfirm);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, needsConfirm);

  // SPEC-003 §9: prepareSend must not perform or report a UYAP-affecting send.
  // The actual send is a separate uyap.confirmSend command after server + local confirmation.
};

const uyapConfirmSend: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;
  const confirmationProof = command.params.confirmationProof;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  if (!jobId || typeof confirmationProof !== "string" || confirmationProof.trim().length === 0) {
    const err: BridgeEvent = {
      type: "error",
      id: cmdId,
      jobId,
      code: "CONFIRMATION_REQUIRED",
      reason: "uyap.confirmSend requires jobId and confirmationProof",
      retryable: false,
    };
    sendEvent(err);
    if (jobId) await reportJobEvent(command.sessionKey, jobId, err);
    return;
  }

  await delay(500);
  sendEvent({
    type: "progress",
    id: cmdId,
    jobId,
    pct: 50,
    message: "Onay kanıtı doğrulandı, gönderim hazırlanıyor...",
  });
  if (jobId)
    await reportJobEvent(command.sessionKey, jobId, {
      type: "progress",
      id: cmdId,
      jobId,
      pct: 50,
      message: "Onay kanıtı doğrulandı, gönderim hazırlanıyor...",
    });

  await delay(500);
  const result = await portalAutomation.confirmSend(command.params);
  await sendAndReport(command.sessionKey, jobId, resultToEvent(cmdId, jobId, result), sendEvent);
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
  sendEvent({
    type: "progress",
    id: cmdId,
    jobId,
    pct: 30,
    message: `Tebligat indiriliyor: ${tebligatId}`,
  });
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

const uyapPromoteArtifact: CommandHandler = async (command, sendEvent) => {
  const jobId = command.jobId;
  const cmdId = command.id;

  sendEvent({ type: "ack", id: cmdId, jobId });
  if (jobId) await reportJobEvent(command.sessionKey, jobId, { type: "ack", id: cmdId, jobId });

  const uploadUrl = command.params.uploadUrl as string | undefined;
  const artifactBytes = command.params.artifactBytes as unknown as ArtifactBytes | undefined;

  if (!uploadUrl || !artifactBytes) {
    const err: BridgeEvent = {
      type: "error",
      id: cmdId,
      jobId,
      code: "VALIDATION_ERROR",
      reason: "uyap.promoteArtifact requires uploadUrl and artifactBytes",
      retryable: false,
    };
    sendEvent(err);
    if (jobId) await reportJobEvent(command.sessionKey, jobId, err);
    return;
  }

  const result = await uploadArtifactToStorage({ uploadUrl, artifact: artifactBytes });

  if (!result.ok) {
    const err: BridgeEvent = {
      type: "error",
      id: cmdId,
      jobId,
      code: result.errorCode ?? "UPLOAD_FAILED",
      reason: result.reason ?? "Artifact upload failed",
      retryable: false,
    };
    sendEvent(err);
    if (jobId) await reportJobEvent(command.sessionKey, jobId, err);
    return;
  }

  const event: BridgeEvent = {
    type: "result",
    id: cmdId,
    jobId,
    data: {
      sha256: result.sha256,
      byteSize: result.byteSize,
    },
  };
  sendEvent(event);
  if (jobId) await reportJobEvent(command.sessionKey, jobId, event);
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
  "uyap.openSession": uyapOpenSession,
  "uyap.queryFile": uyapQueryFile,
  "uyap.listSafahat": uyapListSafahat,
  "uyap.downloadDocument": uyapDownloadDocument,
  "uyap.prepareSend": uyapPrepareSend,
  "uyap.confirmSend": uyapConfirmSend,
  "uyap.promoteArtifact": uyapPromoteArtifact,
  "uets.scanInbox": uetsScanInbox,
  "uets.fetchTebligat": uetsFetchTebligat,
};

export async function executeCommand(
  command: BridgeCommand,
  sendEvent: (event: BridgeEvent) => void,
  options: { auditLog?: LocalAuditLog } = {},
): Promise<void> {
  await options.auditLog?.append("bridge.command_received", {
    id: command.id,
    jobId: command.jobId,
    name: command.name,
    params: command.params,
    sessionKey: command.sessionKey,
  });

  const auditedSendEvent = (event: BridgeEvent) => {
    sendEvent(event);
    void options.auditLog?.append("bridge.event_sent", {
      commandId: command.id,
      commandName: command.name,
      jobId: command.jobId,
      event,
    });
  };

  try {
    const handler = handlers[command.name] ?? notImplemented;
    await handler(command, auditedSendEvent);
  } catch (err) {
    const errorEvent: BridgeEvent = {
      type: "error",
      id: command.id,
      jobId: command.jobId,
      code: "INTERNAL",
      reason: err instanceof Error ? err.message : String(err),
      retryable: false,
    };
    auditedSendEvent(errorEvent);
    if (command.jobId) await reportJobEvent(command.sessionKey, command.jobId, errorEvent);
  } finally {
    if (command.jobId) releaseJob(command.sessionKey, command.jobId);
  }
}
