import type { BridgeCommand } from "@hukukai/contracts";
import type { Session } from "./types";

// SPEC-003 §7 — Per-frame session validation
// Every WS frame after pairing must have a valid sessionKey.

const SESSION_TIMEOUT_MS = 30 * 60_000;
const MAX_COMMANDS_PER_MIN = 30;
const MAX_CONCURRENT_JOBS = 3;

const sessions = new Map<string, Session>();
const commandCounts = new Map<string, { count: number; windowStart: number }>();
const activeJobs = new Map<string, Set<string>>(); // sessionKey → Set<jobId>

export function addSession(session: Session): void {
  sessions.set(session.sessionKey, session);
}

export function getSession(sessionKey: string): Session | null {
  const session = sessions.get(sessionKey);
  if (!session) return null;

  if (Date.now() - session.lastSeenAt > SESSION_TIMEOUT_MS) {
    sessions.delete(session.sessionKey);
    return null;
  }

  session.lastSeenAt = Date.now();
  return session;
}

export function removeSession(sessionKey: string): void {
  sessions.delete(sessionKey);
  commandCounts.delete(sessionKey);
  activeJobs.delete(sessionKey);
}

export function checkCommandRate(sessionKey: string): boolean {
  const now = Date.now();
  let entry = commandCounts.get(sessionKey);
  if (!entry || now - entry.windowStart > 60_000) {
    entry = { count: 0, windowStart: now };
    commandCounts.set(sessionKey, entry);
  }
  entry.count++;
  return entry.count <= MAX_COMMANDS_PER_MIN;
}

export function checkJobCapacity(sessionKey: string, jobId?: string): boolean {
  if (!jobId) return true;

  let jobs = activeJobs.get(sessionKey);
  if (!jobs) {
    jobs = new Set();
    activeJobs.set(sessionKey, jobs);
  }

  if (jobs.has(jobId)) return true;
  if (jobs.size >= MAX_CONCURRENT_JOBS) return false;

  jobs.add(jobId);
  return true;
}

export function releaseJob(sessionKey: string, jobId: string): void {
  const jobs = activeJobs.get(sessionKey);
  if (jobs) {
    jobs.delete(jobId);
    if (jobs.size === 0) {
      activeJobs.delete(sessionKey);
    }
  }
}

export function validateCommand(
  sessionKey: string,
  command: BridgeCommand,
  negotiatedCapabilities: string[],
): { valid: boolean; reason?: string } {
  const session = getSession(sessionKey);
  if (!session) {
    return { valid: false, reason: "SESSION_EXPIRED" };
  }

  if (session.sessionKey !== command.sessionKey) {
    return { valid: false, reason: "SESSION_KEY_MISMATCH" };
  }

  // Check command is within negotiated capabilities
  const capabilityMap: Record<string, string> = {
    "uyap.openSession": "uyap.portalAssist",
    "uyap.queryFile": "uyap.portalAssist",
    "uyap.listSafahat": "uyap.portalAssist",
    "uyap.downloadDocument": "uyap.portalAssist",
    "uyap.prepareSend": "uyap.documentSend",
    "uyap.confirmSend": "uyap.documentSend",
    "uets.scanInbox": "uets.ingest",
    "uets.fetchTebligat": "uets.ingest",
    "sign.eimza": "signature.handoff",
    "sign.mobil": "signature.handoff",
    "files.pick": "localFiles.pickAndHash",
    "files.hash": "localFiles.pickAndHash",
    "ocr.extract": "ocr.localExtract",
    "ai.localDraft": "ai.localDrafting",
  };

  const requiredCapability = capabilityMap[command.name];
  if (requiredCapability && !negotiatedCapabilities.includes(requiredCapability)) {
    return { valid: false, reason: "CAPABILITY_NOT_NEGOTIATED" };
  }

  if (!checkCommandRate(sessionKey)) {
    return { valid: false, reason: "RATE_LIMITED" };
  }

  if (!checkJobCapacity(sessionKey, command.jobId)) {
    return { valid: false, reason: "JOB_CAPACITY_EXCEEDED" };
  }

  return { valid: true };
}
