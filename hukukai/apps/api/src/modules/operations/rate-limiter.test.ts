import { describe, expect, it } from "bun:test";
import { checkRateLimit, extractIp, type RateLimitContext } from "./rate-limiter";

const baseCtx: RateLimitContext = {
  tenantId: "tenant-001",
  userId: "user-001",
  ip: "127.0.0.1",
};

describe("rate-limiter", () => {
  it("allows requests within burst capacity", () => {
    const result = checkRateLimit("/api/matter.list", baseCtx);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeGreaterThanOrEqual(0);
  });

  it("blocks requests when burst is exhausted", () => {
    // AI endpoint: capacity=20
    for (let i = 0; i < 20; i++) {
      const r = checkRateLimit("/api/ai.ask", baseCtx);
      expect(r.allowed).toBe(true);
    }
    const blocked = checkRateLimit("/api/ai.ask", baseCtx);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSec).toBeGreaterThan(0);
  });

  it("uses separate buckets per tenant", () => {
    const ctx2 = { ...baseCtx, tenantId: "tenant-002" };
    // Exhaust tenant-001 AI bucket
    for (let i = 0; i < 20; i++) {
      checkRateLimit("/api/ai.ask", baseCtx);
    }
    // tenant-002 should still have full capacity
    const result = checkRateLimit("/api/ai.ask", ctx2);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBe(19);
  });

  it("uses IP scope for auth endpoints", () => {
    const ctx1 = { ...baseCtx, tenantId: "t1", ip: "10.0.0.1" };
    const ctx2 = { ...baseCtx, tenantId: "t2", ip: "10.0.0.2" };
    // Exhaust IP 10.0.0.1
    for (let i = 0; i < 10; i++) {
      checkRateLimit("/api/auth.login", ctx1);
    }
    // Same IP, different tenant — should be blocked
    const blocked = checkRateLimit("/api/auth.login", {
      ...baseCtx,
      tenantId: "t2",
      ip: "10.0.0.1",
    });
    expect(blocked.allowed).toBe(false);
    // Different IP — should be allowed
    const allowed = checkRateLimit("/api/auth.login", ctx2);
    expect(allowed.allowed).toBe(true);
  });

  it("applies default limit to unlisted routes", () => {
    const result = checkRateLimit("/api/health.ping", baseCtx);
    expect(result.allowed).toBe(true);
    expect(result.remaining).toBeLessThanOrEqual(120);
  });

  it("extracts IP from X-Forwarded-For header", () => {
    const req = new Request("https://example.com/api/test", {
      headers: { "X-Forwarded-For": "203.0.113.5, 10.0.0.1" },
    });
    expect(extractIp(req)).toBe("203.0.113.5");
  });

  it("extracts IP from X-Real-IP header", () => {
    const req = new Request("https://example.com/api/test", {
      headers: { "X-Real-IP": "203.0.113.10" },
    });
    expect(extractIp(req)).toBe("203.0.113.10");
  });

  it("rate limit response has correct status and headers", async () => {
    const { rateLimitResponse } = await import("./rate-limiter");
    const res = rateLimitResponse(30);
    expect(res.status).toBe(429);
    expect(res.headers.get("Retry-After")).toBe("30");
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error.code).toBe("RATE_LIMITED");
  });
});
