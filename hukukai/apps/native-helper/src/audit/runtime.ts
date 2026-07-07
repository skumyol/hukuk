import { join } from "node:path";
import { LocalAuditLog } from "./local-log";

let cachedLog: LocalAuditLog | null | undefined;

export function getRuntimeLocalAuditLog(): LocalAuditLog | null {
  if (cachedLog !== undefined) return cachedLog;

  const explicitPath = process.env.HUKUKAI_HELPER_AUDIT_LOG_PATH;
  const logDir = process.env.HUKUKAI_HELPER_LOG_DIR;
  const logPath = explicitPath ?? (logDir ? join(logDir, "helper-audit.jsonl") : undefined);
  cachedLog = logPath ? new LocalAuditLog(logPath) : null;
  return cachedLog;
}
