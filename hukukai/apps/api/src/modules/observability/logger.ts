// D20 / SPEC-007 §7 — Structured logger (PII-safe, JSON)
// Never logs PII directly. Fields like tenant_id and request_id are safe identifiers.
// All structured logs go to stdout in JSON format for Loki/CloudWatch collection.

export type LogLevel = "debug" | "info" | "warn" | "error" | "fatal";

export type LogContext = {
  tenantId?: string;
  requestId?: string;
  jobId?: string;
  module?: string;
  [key: string]: unknown;
};

type LogEntry = {
  timestamp: string;
  level: LogLevel;
  message: string;
  module?: string;
  tenantId?: string;
  requestId?: string;
  jobId?: string;
  [key: string]: unknown;
};

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
  fatal: 50,
};

const minLevel: LogLevel = (process.env.LOG_LEVEL as LogLevel) ?? "info";

// PII patterns to scrub from log messages
const PII_PATTERNS: Array<{ regex: RegExp; replacement: string }> = [
  { regex: /\b\d{11}\b/g, replacement: "[TCKN]" },
  { regex: /\b\d{10}\b/g, replacement: "[VKN]" },
  { regex: /\bTR\d{2}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{4}\s?\d{2}\b/g, replacement: "[IBAN]" },
  { regex: /\b0\s?5\d{2}\s?\d{3}\s?\d{2}\s?\d{2}\b/g, replacement: "[PHONE]" },
  { regex: /\b0\s?\d{3}\s?\d{3}\s?\d{2}\s?\d{2}\b/g, replacement: "[PHONE]" },
  { regex: /[\w.+-]+@[\w-]+\.[\w.-]+/g, replacement: "[EMAIL]" },
];

function scrubPII(text: string): string {
  let result = text;
  for (const { regex, replacement } of PII_PATTERNS) {
    result = result.replace(regex, replacement);
  }
  return result;
}

function shouldLog(level: LogLevel): boolean {
  return LEVEL_PRIORITY[level] >= LEVEL_PRIORITY[minLevel];
}

function emit(entry: LogEntry): void {
  const output = JSON.stringify(entry);
  if (entry.level === "error" || entry.level === "fatal") {
    process.stderr.write(`${output}\n`);
  } else {
    process.stdout.write(`${output}\n`);
  }
}

export class Logger {
  private context: LogContext;

  constructor(context: LogContext = {}) {
    this.context = context;
  }

  child(extra: LogContext): Logger {
    return new Logger({ ...this.context, ...extra });
  }

  debug(message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog("debug")) return;
    emit(this.buildEntry("debug", message, meta));
  }

  info(message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog("info")) return;
    emit(this.buildEntry("info", message, meta));
  }

  warn(message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog("warn")) return;
    emit(this.buildEntry("warn", message, meta));
  }

  error(message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog("error")) return;
    emit(this.buildEntry("error", message, meta));
  }

  fatal(message: string, meta?: Record<string, unknown>): void {
    if (!shouldLog("fatal")) return;
    emit(this.buildEntry("fatal", message, meta));
  }

  private buildEntry(level: LogLevel, message: string, meta?: Record<string, unknown>): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message: scrubPII(message),
      ...this.context,
    };

    if (meta) {
      for (const [key, value] of Object.entries(meta)) {
        if (typeof value === "string") {
          entry[key] = scrubPII(value);
        } else {
          entry[key] = value;
        }
      }
    }

    return entry;
  }
}

// Default logger for module-level use
export const log = new Logger({ module: "api" });

// Worker logger
export const workerLog = new Logger({ module: "worker" });
