import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { BridgeCommand, BridgeEvent } from "@hukukai/contracts";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalAuditLog, readLocalAuditLog, verifyLocalAuditLog } from "../audit/local-log";
import { helperCapabilities } from "../capabilities";
import { executeCommand } from "./index";

const originalFetch = globalThis.fetch;

beforeAll(() => {
  const fetchStub = Object.assign(
    () => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })),
    { preconnect: originalFetch.preconnect },
  );
  globalThis.fetch = fetchStub as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = originalFetch;
});

function collectEvents() {
  const events: BridgeEvent[] = [];
  return {
    events,
    sendEvent(event: BridgeEvent) {
      events.push(event);
    },
  };
}

describe("SPEC-003 §9 — UYAP confirmation boundary", () => {
  test("helper only advertises implemented capability families", () => {
    expect(helperCapabilities).toEqual(["uyap.portalAssist", "uyap.documentSend", "uets.ingest"]);
  });

  test("uyap.prepareSend asks for confirmation but does not report sent result", async () => {
    const { events, sendEvent } = collectEvents();
    const command: BridgeCommand = {
      type: "command",
      sessionKey: "session-1",
      id: "cmd-prepare",
      jobId: "job-1",
      name: "uyap.prepareSend",
      params: {},
    };

    await executeCommand(command, sendEvent);

    expect(events.map((event) => event.type)).toEqual(["ack", "needs_confirmation"]);
    expect(events.some((event) => event.type === "result")).toBe(false);
  });

  test("uyap.openSession is handled by the portal adapter", async () => {
    const { events, sendEvent } = collectEvents();
    const command: BridgeCommand = {
      type: "command",
      sessionKey: "session-1",
      id: "cmd-open",
      name: "uyap.openSession",
      params: {},
    };

    await executeCommand(command, sendEvent);

    expect(events.map((event) => event.type)).toEqual(["ack", "result"]);
    const result = events.find((event) => event.type === "result");
    expect(result).toMatchObject({
      type: "result",
      data: { portalUrl: "https://avukat.uyap.gov.tr/" },
    });
  });

  test("uyap.downloadDocument returns an artifact reference", async () => {
    const { events, sendEvent } = collectEvents();
    const command: BridgeCommand = {
      type: "command",
      sessionKey: "session-1",
      id: "cmd-download",
      name: "uyap.downloadDocument",
      params: { documentId: "doc-1" },
    };

    await executeCommand(command, sendEvent);

    const result = events.find((event) => event.type === "result");
    expect(result).toMatchObject({
      type: "result",
      artifacts: [{ kind: "uyap_document", filename: "doc-1.pdf" }],
    });
  });

  test("uyap.confirmSend rejects missing confirmation proof", async () => {
    const { events, sendEvent } = collectEvents();
    const command: BridgeCommand = {
      type: "command",
      sessionKey: "session-1",
      id: "cmd-confirm",
      jobId: "job-1",
      name: "uyap.confirmSend",
      params: {},
    };

    await executeCommand(command, sendEvent);

    const error = events.find((event) => event.type === "error");
    expect(error).toMatchObject({
      type: "error",
      code: "CONFIRMATION_REQUIRED",
      retryable: false,
    });
    expect(events.some((event) => event.type === "result")).toBe(false);
  });

  test("executeCommand can emit tamper-evident local audit records", async () => {
    const auditDir = await mkdtemp(join(tmpdir(), "hukukai-command-audit-"));
    try {
      const auditPath = join(auditDir, "audit.jsonl");
      const auditLog = new LocalAuditLog(auditPath, () => new Date("2026-07-07T12:00:00.000Z"));
      const { sendEvent } = collectEvents();
      const command: BridgeCommand = {
        type: "command",
        sessionKey: "session-secret",
        id: "cmd-open-audited",
        name: "uyap.openSession",
        params: {},
      };

      await executeCommand(command, sendEvent, { auditLog });
      await auditLog.flush();

      const entries = await readLocalAuditLog(auditPath);
      expect(entries.map((entry) => entry.eventType)).toEqual([
        "bridge.command_received",
        "bridge.event_sent",
        "bridge.event_sent",
      ]);
      expect(entries[0]?.payload.sessionKey).toBe("[redacted]");
      expect(await verifyLocalAuditLog(auditPath)).toMatchObject({ ok: true });
    } finally {
      await rm(auditDir, { recursive: true, force: true });
    }
  });
});
