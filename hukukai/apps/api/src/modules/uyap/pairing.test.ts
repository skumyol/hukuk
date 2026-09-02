import { describe, expect, test } from "bun:test";
import {
  checkVerifyRateLimit,
  generatePairingToken,
  registerSession,
  validateSession,
  verifyPairingToken,
} from "./pairing";

describe("SPEC-003 §5 — Pairing token lifecycle", () => {
  test("generatePairingToken returns token with 60s TTL", () => {
    const result = generatePairingToken("tenant-1", "user-1");
    expect(result.token).toHaveLength(64); // 32 bytes hex
    expect(result.expiresInSec).toBe(60);
  });

  test("verifyPairingToken succeeds with valid token", () => {
    const { token } = generatePairingToken("tenant-2", "user-2");
    const result = verifyPairingToken(token);
    expect(result.valid).toBe(true);
    expect(result.pairingId).toBeDefined();
  });

  test("verifyPairingToken rejects token replay (single-use)", () => {
    const { token } = generatePairingToken("tenant-3", "user-3");
    const first = verifyPairingToken(token);
    expect(first.valid).toBe(true);

    const second = verifyPairingToken(token);
    expect(second.valid).toBe(false);
  });

  test("verifyPairingToken rejects invalid token", () => {
    const result = verifyPairingToken("completely-invalid-token");
    expect(result.valid).toBe(false);
    expect(result.pairingId).toBeUndefined();
  });

  test("verifyPairingToken does not leak tenant/user info on failure", () => {
    const result = verifyPairingToken("bad-token");
    expect(result).toEqual({ valid: false });
  });

  test("registerSession + validateSession round-trip", () => {
    const { token } = generatePairingToken("tenant-4", "user-4");
    const verifyResult = verifyPairingToken(token);
    expect(verifyResult.valid).toBe(true);
    expect(verifyResult.pairingId).toBeDefined();

    // biome-ignore lint/style/noNonNullAssertion: test assertion
    const registered = registerSession(verifyResult.pairingId!, "test-session-key-1", "0.3.0", [
      "uyap.portalAssist",
    ]);
    expect(registered).toBe(true);

    const session = validateSession("test-session-key-1");
    expect(session).not.toBeNull();
    expect(session?.tenantId).toBe("tenant-4");
    expect(session?.userId).toBe("user-4");
  });

  test("registerSession rejects unknown pairingId", () => {
    const result = registerSession("nonexistent-pairing", "sk", "0.3.0", []);
    expect(result).toBe(false);
  });

  test("validateSession returns null for unknown session", () => {
    expect(validateSession("nonexistent-session")).toBeNull();
  });

  test("checkVerifyRateLimit allows up to 10 per minute", () => {
    for (let i = 0; i < 10; i++) {
      expect(checkVerifyRateLimit("ip-test-1")).toBe(true);
    }
    expect(checkVerifyRateLimit("ip-test-1")).toBe(false);
  });

  test("checkVerifyRateLimit is per-IP", () => {
    // ip-test-2 should still be allowed even if ip-test-1 is exhausted
    expect(checkVerifyRateLimit("ip-test-2")).toBe(true);
  });
});
