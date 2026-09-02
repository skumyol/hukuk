import type { PairingVerifyResponse } from "@hukukai/contracts";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

// SPEC-003 §5 — In-memory pairing token store
// Tokens are single-use, 60s TTL, crypto-random.
// The helper calls pairingVerify with the token; on success it gets a pairingId
// to correlate with sessionRegister. No tenant/user info is leaked on invalid tokens.

type PairingTokenEntry = {
  token: string;
  tenantId: string;
  userId: string;
  pairingId: string;
  expiresAt: number;
  used: boolean;
};

type SessionEntry = {
  sessionKey: string;
  tenantId: string;
  userId: string;
  helperVersion: string;
  capabilities: string[];
  createdAt: number;
  lastSeenAt: number;
};

const TOKEN_TTL_MS = 60_000;
const SESSION_TIMEOUT_MS = 30 * 60_000;
const MAX_TOKENS_PER_USER = 5;
const MAX_VERIFY_PER_IP = 10;
const VERIFY_WINDOW_MS = 60_000;

const tokenStore = new Map<string, PairingTokenEntry>();
const pairingPending = new Map<string, { tenantId: string; userId: string; expiresAt: number }>();
const sessionStore = new Map<string, SessionEntry>();
const verifyAttempts = new Map<string, { count: number; windowStart: number }>();

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

function cleanupExpired(): void {
  const now = Date.now();
  for (const [key, entry] of tokenStore) {
    if (entry.expiresAt < now || entry.used) {
      tokenStore.delete(key);
    }
  }
  for (const [key, pending] of pairingPending) {
    if (pending.expiresAt < now) {
      pairingPending.delete(key);
    }
  }
  for (const [key, session] of sessionStore) {
    if (now - session.lastSeenAt > SESSION_TIMEOUT_MS) {
      sessionStore.delete(key);
    }
  }
}

export function generatePairingToken(
  tenantId: string,
  userId: string,
): {
  token: string;
  expiresInSec: number;
} {
  cleanupExpired();

  // Rate limit: max MAX_TOKENS_PER_USER active tokens per user
  let userTokenCount = 0;
  for (const entry of tokenStore.values()) {
    if (entry.tenantId === tenantId && entry.userId === userId && !entry.used) {
      userTokenCount++;
    }
  }
  if (userTokenCount >= MAX_TOKENS_PER_USER) {
    throw new ApiErrorException(
      ErrorCodes.RATE_LIMITED,
      "Too many active pairing tokens. Wait for them to expire.",
      undefined,
      429,
    );
  }

  const token = randomHex(32);
  const pairingId = randomHex(16);
  const expiresAt = Date.now() + TOKEN_TTL_MS;

  tokenStore.set(token, {
    token,
    tenantId,
    userId,
    pairingId,
    expiresAt,
    used: false,
  });

  pairingPending.set(pairingId, { tenantId, userId, expiresAt });

  return { token, expiresInSec: 60 };
}

export function verifyPairingToken(token: string): PairingVerifyResponse {
  cleanupExpired();

  const entry = tokenStore.get(token);
  if (!entry || entry.used || entry.expiresAt < Date.now()) {
    return { valid: false };
  }

  entry.used = true;
  tokenStore.delete(token);

  return { valid: true, pairingId: entry.pairingId };
}

export function registerSession(
  pairingId: string,
  sessionKey: string,
  helperVersion: string,
  capabilities: string[],
): boolean {
  cleanupExpired();

  const pending = pairingPending.get(pairingId);
  if (!pending || pending.expiresAt < Date.now()) {
    return false;
  }

  pairingPending.delete(pairingId);

  sessionStore.set(sessionKey, {
    sessionKey,
    tenantId: pending.tenantId,
    userId: pending.userId,
    helperVersion,
    capabilities,
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
  });

  return true;
}

export function validateSession(sessionKey: string): {
  tenantId: string;
  userId: string;
} | null {
  const session = sessionStore.get(sessionKey);
  if (!session) return null;

  if (Date.now() - session.lastSeenAt > SESSION_TIMEOUT_MS) {
    sessionStore.delete(sessionKey);
    return null;
  }

  session.lastSeenAt = Date.now();
  return { tenantId: session.tenantId, userId: session.userId };
}

export function checkVerifyRateLimit(ip: string): boolean {
  const now = Date.now();
  let entry = verifyAttempts.get(ip);
  if (!entry || now - entry.windowStart > VERIFY_WINDOW_MS) {
    entry = { count: 0, windowStart: now };
    verifyAttempts.set(ip, entry);
  }
  entry.count++;
  return entry.count <= MAX_VERIFY_PER_IP;
}
