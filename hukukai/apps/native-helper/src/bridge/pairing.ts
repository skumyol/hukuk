import type {
  BridgeEvent,
  NativeHelperCapability,
  PairingVerifyResponse,
} from "@hukukai/contracts";
import type { PairingResult, Session } from "./types";

// SPEC-003 §5 — Pairing handshake
// 1. Web app sends { type: "pair", token, webAppVersion }
// 2. Helper calls API helper.pairingVerify with token
// 3. If valid, helper generates sessionKey and calls API helper.sessionRegister
// 4. Helper sends { type: "paired", sessionKey, capabilities, helperVersion }

const API_BASE_URL = process.env.API_BASE_URL ?? "http://localhost:4000";
const HELPER_VERSION = "0.3.0";

const usedTokens = new Set<string>();

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function performPairing(
  token: string,
  capabilities: NativeHelperCapability[],
): Promise<PairingResult> {
  // Reject token replay (even within TTL)
  if (usedTokens.has(token)) {
    return { success: false, error: "PAIR_REJECTED" };
  }

  // Call API to verify token
  let verifyResult: PairingVerifyResponse;
  try {
    const resp = await fetch(`${API_BASE_URL}/api/helper.pairingVerify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const body = await resp.json();
    verifyResult = body.data ?? body;
  } catch {
    return { success: false, error: "PAIR_API_UNREACHABLE" };
  }

  if (!verifyResult.valid || !verifyResult.pairingId) {
    return { success: false, error: "PAIR_REJECTED" };
  }

  // Burn the token locally
  usedTokens.add(token);
  // Clean up old used tokens periodically (keep set bounded)
  if (usedTokens.size > 1000) {
    const arr = Array.from(usedTokens);
    usedTokens.clear();
    for (const t of arr.slice(-500)) usedTokens.add(t);
  }

  // Generate sessionKey
  const sessionKey = randomHex(32);

  // Register session with API
  try {
    const resp = await fetch(`${API_BASE_URL}/api/helper.sessionRegister`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        pairingId: verifyResult.pairingId,
        sessionKey,
        helperVersion: HELPER_VERSION,
        capabilities,
      }),
    });
    const body = await resp.json();
    if (!body.data?.registered) {
      return { success: false, error: "SESSION_REGISTER_FAILED" };
    }
  } catch {
    return { success: false, error: "SESSION_REGISTER_FAILED" };
  }

  return {
    success: true,
    sessionKey,
    capabilities,
  };
}

export async function reportJobEvent(
  sessionKey: string,
  jobId: string,
  event: BridgeEvent,
): Promise<void> {
  try {
    await fetch(`${API_BASE_URL}/api/helper.jobEvent`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobId, sessionKey, event }),
    });
  } catch (err) {
    console.error("[bridge] failed to report job event:", err);
  }
}

export function createSession(sessionKey: string, capabilities: NativeHelperCapability[]): Session {
  return {
    sessionKey,
    capabilities,
    helperVersion: HELPER_VERSION,
    createdAt: Date.now(),
    lastSeenAt: Date.now(),
  };
}

export { HELPER_VERSION };
