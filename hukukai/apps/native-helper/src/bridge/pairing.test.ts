import { describe, expect, test } from "bun:test";
import type { BridgeCommand } from "@hukukai/contracts";
import {
  addSession,
  checkCommandRate,
  getSession,
  removeSession,
  validateCommand,
} from "./session";

describe("SPEC-003 §7 — Session validation", () => {
  test("addSession + getSession round-trip", () => {
    addSession({
      sessionKey: "test-sk-1",
      capabilities: [],
      helperVersion: "0.3.0",
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    });

    const session = getSession("test-sk-1");
    expect(session).not.toBeNull();
    expect(session?.sessionKey).toBe("test-sk-1");

    removeSession("test-sk-1");
    expect(getSession("test-sk-1")).toBeNull();
  });

  test("validateCommand rejects unknown session", () => {
    const command: BridgeCommand = {
      type: "command",
      sessionKey: "nonexistent",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    };

    const result = validateCommand("nonexistent", command, []);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("SESSION_EXPIRED");
  });

  test("validateCommand rejects session key mismatch", () => {
    addSession({
      sessionKey: "test-sk-2",
      capabilities: [],
      helperVersion: "0.3.0",
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    });

    const command: BridgeCommand = {
      type: "command",
      sessionKey: "wrong-key",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    };

    const result = validateCommand("test-sk-2", command, []);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("SESSION_KEY_MISMATCH");

    removeSession("test-sk-2");
  });

  test("validateCommand rejects capability not negotiated", () => {
    addSession({
      sessionKey: "test-sk-3",
      capabilities: [],
      helperVersion: "0.3.0",
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    });

    const command: BridgeCommand = {
      type: "command",
      sessionKey: "test-sk-3",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    };

    const result = validateCommand("test-sk-3", command, []);
    expect(result.valid).toBe(false);
    expect(result.reason).toBe("CAPABILITY_NOT_NEGOTIATED");

    removeSession("test-sk-3");
  });

  test("validateCommand accepts when capability is negotiated", () => {
    addSession({
      sessionKey: "test-sk-4",
      capabilities: [],
      helperVersion: "0.3.0",
      createdAt: Date.now(),
      lastSeenAt: Date.now(),
    });

    const command: BridgeCommand = {
      type: "command",
      sessionKey: "test-sk-4",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    };

    const result = validateCommand("test-sk-4", command, ["uyap.portalAssist"]);
    expect(result.valid).toBe(true);

    removeSession("test-sk-4");
  });

  test("checkCommandRate enforces rate limit", () => {
    // The rate limit is 30 commands per minute
    for (let i = 0; i < 30; i++) {
      expect(checkCommandRate("rate-test-sk")).toBe(true);
    }
    // 31st should be rejected
    expect(checkCommandRate("rate-test-sk")).toBe(false);
  });
});
