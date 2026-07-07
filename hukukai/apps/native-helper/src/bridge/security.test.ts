import { describe, expect, test } from "bun:test";
import { isHostLoopback, isOriginAllowed, securitySelfCheck } from "./security";

describe("SPEC-003 §4 — Bridge security (T7)", () => {
  describe("Origin allowlist", () => {
    test("allows localhost:3000", () => {
      expect(isOriginAllowed("http://localhost:3000")).toBe(true);
    });

    test("allows 127.0.0.1:3000", () => {
      expect(isOriginAllowed("http://127.0.0.1:3000")).toBe(true);
    });

    test("rejects null origin", () => {
      expect(isOriginAllowed(null)).toBe(false);
    });

    test("rejects arbitrary origin", () => {
      expect(isOriginAllowed("https://evil.example.com")).toBe(false);
    });

    test("rejects empty string", () => {
      expect(isOriginAllowed("")).toBe(false);
    });
  });

  describe("Host loopback validation", () => {
    test("allows 127.0.0.1", () => {
      expect(isHostLoopback("127.0.0.1")).toBe(true);
    });

    test("allows 127.0.0.1 with port", () => {
      expect(isHostLoopback("127.0.0.1:51900")).toBe(true);
    });

    test("allows localhost", () => {
      expect(isHostLoopback("localhost")).toBe(true);
    });

    test("allows localhost with port", () => {
      expect(isHostLoopback("localhost:51900")).toBe(true);
    });

    test("rejects null host", () => {
      expect(isHostLoopback(null)).toBe(false);
    });

    test("rejects external IP", () => {
      expect(isHostLoopback("192.168.1.1")).toBe(false);
    });

    test("rejects external IP with port", () => {
      expect(isHostLoopback("10.0.0.1:51900")).toBe(false);
    });

    test("rejects 0.0.0.0", () => {
      expect(isHostLoopback("0.0.0.0")).toBe(false);
    });
  });

  describe("Security self-check", () => {
    test("all security checks pass", () => {
      const checks = securitySelfCheck();
      expect(checks.originAllowlist).toBe(true);
      expect(checks.hostValidation).toBe(true);
      expect(checks.sessionKeyEnforcement).toBe(true);
      expect(checks.tokenReplayProtection).toBe(true);
      expect(checks.allPassed).toBe(true);
    });
  });
});
