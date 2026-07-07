import { describe, expect, test } from "bun:test";
import {
  bridgeCommandSchema,
  bridgeEventSchema,
  bridgePairMessageSchema,
  commandNameEnum,
  helperJobEventRequestSchema,
  helperSessionRegisterRequestSchema,
  nativeHelperCapabilityEnum,
  pairingVerifyRequestSchema,
  uyapJobCreateRequestSchema,
  uyapJobListRequestSchema,
} from "./schemas";

describe("SPEC-003 bridge schemas", () => {
  test("commandNameEnum covers all SPEC-003 §8 commands", () => {
    const expected = [
      "uyap.openSession",
      "uyap.queryFile",
      "uyap.listSafahat",
      "uyap.downloadDocument",
      "uyap.prepareSend",
      "uyap.confirmSend",
      "uets.scanInbox",
      "uets.fetchTebligat",
      "sign.eimza",
      "sign.mobil",
      "files.pick",
      "files.hash",
      "ocr.extract",
      "ai.localDraft",
    ];
    for (const cmd of expected) {
      expect(commandNameEnum.safeParse(cmd).success).toBe(true);
    }
  });

  test("nativeHelperCapabilityEnum covers all capabilities", () => {
    const expected = [
      "uyap.portalAssist",
      "uyap.documentSend",
      "uets.ingest",
      "signature.handoff",
      "localFiles.pickAndHash",
      "ocr.localExtract",
      "ai.localDrafting",
    ];
    for (const cap of expected) {
      expect(nativeHelperCapabilityEnum.safeParse(cap).success).toBe(true);
    }
  });

  test("bridgeCommandSchema validates a valid command", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      sessionKey: "abc123",
      id: "cmd-1",
      jobId: "job-1",
      name: "uyap.queryFile",
      params: { esasNo: "2024/1234" },
    });
    expect(result.success).toBe(true);
  });

  test("bridgeCommandSchema rejects unknown command name", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      sessionKey: "abc123",
      id: "cmd-1",
      name: "uyap.invalidCommand",
      params: {},
    });
    expect(result.success).toBe(false);
  });

  test("bridgeCommandSchema rejects missing sessionKey", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    });
    expect(result.success).toBe(false);
  });

  test("bridgePairMessageSchema validates pair message", () => {
    const result = bridgePairMessageSchema.safeParse({
      type: "pair",
      token: "some-token",
      webAppVersion: "1.0.0",
    });
    expect(result.success).toBe(true);
  });

  test("bridgeEventSchema validates all event types", () => {
    expect(
      bridgeEventSchema.safeParse({ type: "ack", id: "cmd-1" }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "progress",
        id: "cmd-1",
        pct: 50,
        message: "Working...",
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "needs_confirmation",
        id: "cmd-1",
        jobId: "job-1",
        summary: "Send document",
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "result",
        id: "cmd-1",
        data: { status: "ok" },
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "error",
        id: "cmd-1",
        code: "INTERNAL",
        reason: "Something went wrong",
        retryable: false,
      }).success,
    ).toBe(true);
  });

  test("bridgeEventSchema rejects missing retryable on error", () => {
    const result = bridgeEventSchema.safeParse({
      type: "error",
      id: "cmd-1",
      code: "INTERNAL",
      reason: "fail",
    });
    expect(result.success).toBe(false);
  });

  test("pairingVerifyRequestSchema requires token", () => {
    expect(pairingVerifyRequestSchema.safeParse({ token: "abc" }).success).toBe(true);
    expect(pairingVerifyRequestSchema.safeParse({}).success).toBe(false);
  });

  test("helperSessionRegisterRequestSchema validates", () => {
    expect(
      helperSessionRegisterRequestSchema.safeParse({
        pairingId: "pid-1",
        sessionKey: "sk-1",
        helperVersion: "0.3.0",
        capabilities: ["uyap.portalAssist"],
      }).success,
    ).toBe(true);
  });

  test("helperJobEventRequestSchema validates with valid event", () => {
    expect(
      helperJobEventRequestSchema.safeParse({
        jobId: "550e8400-e29b-41d4-a716-446655440000",
        sessionKey: "sk-1",
        event: { type: "ack", id: "cmd-1" },
      }).success,
    ).toBe(true);
  });

  test("uyapJobCreateRequestSchema validates", () => {
    expect(
      uyapJobCreateRequestSchema.safeParse({
        kind: "uyap_query",
        command: "uyap.queryFile",
        params: { esasNo: "2024/1234" },
      }).success,
    ).toBe(true);
  });

  test("uyapJobCreateRequestSchema rejects invalid kind", () => {
    expect(
      uyapJobCreateRequestSchema.safeParse({
        kind: "invalid_kind",
        command: "uyap.queryFile",
        params: {},
      }).success,
    ).toBe(false);
  });

  test("uyapJobListRequestSchema validates with filters", () => {
    expect(
      uyapJobListRequestSchema.safeParse({
        status: "awaiting_user",
        kind: "uyap_query",
      }).success,
    ).toBe(true);
  });
});
