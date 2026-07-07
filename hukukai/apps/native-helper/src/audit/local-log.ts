import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

const GENESIS_HASH = "0".repeat(64);
const REDACTED = "[redacted]";

export type LocalAuditEventType =
  | "bridge.paired"
  | "bridge.command_received"
  | "bridge.command_rejected"
  | "bridge.event_sent"
  | "update.staged"
  | "update.apply_started"
  | "update.applied"
  | "update.rollback_required"
  | "update.rolled_back"
  | "update.rollback_failed"
  | "update.failed"
  | "update.check_failed"
  | "update.check_no_update"
  | "bridge.extension_message";

export type LocalAuditLogEntry = {
  sequence: number;
  timestamp: string;
  eventType: LocalAuditEventType;
  payload: Record<string, unknown>;
  previousHash: string;
  hash: string;
};

export type LocalAuditLogVerification =
  | { ok: true; entries: LocalAuditLogEntry[]; lastHash: string }
  | { ok: false; entries: LocalAuditLogEntry[]; reason: string; sequence?: number };

export class LocalAuditLog {
  private pendingAppend: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly path: string,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async append(
    eventType: LocalAuditEventType,
    payload: Record<string, unknown>,
  ): Promise<LocalAuditLogEntry> {
    const append = this.pendingAppend.then(() => this.appendUnlocked(eventType, payload));
    this.pendingAppend = append.catch(() => undefined);
    return append;
  }

  async flush(): Promise<void> {
    await this.pendingAppend;
  }

  private async appendUnlocked(
    eventType: LocalAuditEventType,
    payload: Record<string, unknown>,
  ): Promise<LocalAuditLogEntry> {
    const current = await readLocalAuditLog(this.path);
    const lastEntry = current.at(-1);
    const entryWithoutHash = {
      sequence: lastEntry ? lastEntry.sequence + 1 : 1,
      timestamp: this.now().toISOString(),
      eventType,
      payload: redactSensitivePayload(payload),
      previousHash: lastEntry?.hash ?? GENESIS_HASH,
    };
    const entry = {
      ...entryWithoutHash,
      hash: hashLogEntry(entryWithoutHash),
    };

    await mkdir(dirname(this.path), { recursive: true });
    const tempPath = `${this.path}.tmp`;
    const content = [...current, entry].map((item) => JSON.stringify(item)).join("\n");
    await writeFile(tempPath, `${content}\n`);
    await rename(tempPath, this.path);
    return entry;
  }
}

export async function readLocalAuditLog(path: string): Promise<LocalAuditLogEntry[]> {
  try {
    const raw = await readFile(path, "utf8");
    if (raw.trim().length === 0) return [];
    return raw
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as LocalAuditLogEntry);
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

export async function verifyLocalAuditLog(path: string): Promise<LocalAuditLogVerification> {
  const entries = await readLocalAuditLog(path);
  let previousHash = GENESIS_HASH;

  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index];
    if (entry.sequence !== index + 1) {
      return {
        ok: false,
        entries,
        reason: "Sequence gap or reorder detected",
        sequence: entry.sequence,
      };
    }
    if (entry.previousHash !== previousHash) {
      return {
        ok: false,
        entries,
        reason: "Previous hash mismatch",
        sequence: entry.sequence,
      };
    }

    const { hash: _hash, ...entryWithoutHash } = entry;
    const expectedHash = hashLogEntry(entryWithoutHash);
    if (entry.hash !== expectedHash) {
      return {
        ok: false,
        entries,
        reason: "Entry hash mismatch",
        sequence: entry.sequence,
      };
    }
    previousHash = entry.hash;
  }

  return { ok: true, entries, lastHash: previousHash };
}

export function hashLogEntry(entry: Omit<LocalAuditLogEntry, "hash">): string {
  return createHash("sha256").update(canonicalize(entry)).digest("hex");
}

export function redactSensitivePayload(value: unknown): Record<string, unknown> {
  const redacted = redactValue(value);
  if (!redacted || typeof redacted !== "object" || Array.isArray(redacted)) return {};
  return redacted as Record<string, unknown>;
}

function redactValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactValue);
  if (!value || typeof value !== "object") return value;

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).flatMap(([key, entryValue]) => {
      if (entryValue === undefined) return [];
      if (isSensitiveKey(key)) return [[key, REDACTED]];
      return [[key, redactValue(entryValue)]];
    }),
  );
}

function isSensitiveKey(key: string): boolean {
  const normalized = key.toLowerCase();
  return (
    normalized.includes("sessionkey") ||
    normalized.includes("token") ||
    normalized.includes("password") ||
    normalized.includes("secret") ||
    normalized.includes("credential") ||
    normalized.includes("confirmationproof")
  );
}

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;

  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${canonicalize(entryValue)}`)
    .join(",")}}`;
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}
