import type { BridgeCommand, BridgeEvent } from "@hukukai/contracts";
import type { CommandHandler } from "../bridge/types";
import { reportJobEvent } from "../bridge/pairing";
import { releaseJob } from "../bridge/session";

// SPEC-003 §8 — Command stubs
// Two implemented stubs: one read-only (uyap.queryFile), one confirmation-required (uyap.prepareSend).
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
