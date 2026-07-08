import type { ImportEntity } from "@hukukai/contracts";
import type { DeadlineSource, MatterKind, PartyRole } from "@hukukai/domain";

export type CsvRow = Record<string, string>;
export type ImportKeyMap = Map<string, string>;

const MATTER_KINDS = new Set<MatterKind>(["litigation", "advisory", "mediation", "enforcement"]);
const PARTY_ROLES = new Set<PartyRole>([
  "davaci",
  "davali",
  "vekil",
  "muvekkil",
  "ucuncu_kisi",
  "tanik",
  "bilirkisi",
]);
const DEADLINE_SOURCES = new Set<DeadlineSource>(["manual", "uyap", "uets", "ai_suggested"]);
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseCsv(csvData: string): { headers: string[]; rows: CsvRow[] } {
  const lines = csvData.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const headers = splitCsvLine(lines[0]);
  const rows: CsvRow[] = [];

  for (let i = 1; i < lines.length; i++) {
    const values = splitCsvLine(lines[i]);
    const row: CsvRow = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = values[j] ?? "";
    }
    rows.push(row);
  }

  return { headers, rows };
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function applyMapping(
  row: CsvRow,
  mapping: Record<string, string> | undefined,
): Record<string, unknown> {
  if (!mapping) return { ...row };
  const mapped: Record<string, unknown> = {};
  for (const [csvColumn, fieldName] of Object.entries(mapping)) {
    mapped[fieldName] = row[csvColumn] ?? "";
  }
  return mapped;
}

export function cleanString(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function isUuid(value: unknown): boolean {
  return typeof value === "string" && UUID_RE.test(value.trim());
}

function validateRequiredUuid(row: Record<string, unknown>, field: string, errors: string[]): void {
  const value = String(row[field] ?? "").trim();
  if (!value) {
    errors.push(`${field} is required`);
  } else if (!isUuid(value)) {
    errors.push(`${field} must be a valid UUID`);
  }
}

function validateOptionalUuid(row: Record<string, unknown>, field: string, errors: string[]): void {
  const value = String(row[field] ?? "").trim();
  if (value && !isUuid(value)) {
    errors.push(`${field} must be a valid UUID`);
  }
}

export function normalizeMapping(
  mapping: Record<string, string> | undefined,
): Record<string, string> {
  return Object.fromEntries(Object.entries(mapping ?? {}).sort(([a], [b]) => a.localeCompare(b)));
}

export function validateTckn(tckn: string): boolean {
  if (!/^\d{11}$/.test(tckn)) return false;
  const digits = tckn.split("").map(Number);
  const sum10 = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const sum11 = digits[1] + digits[3] + digits[5] + digits[7];
  const c10 = (sum10 * 7 - sum11) % 10;
  const c11 = (sum10 + sum11 + digits[9]) % 10;
  return digits[9] === c10 && digits[10] === c11;
}

export function validateVkn(vkn: string): boolean {
  if (!/^\d{10}$/.test(vkn)) return false;
  const digits = vkn.split("").map(Number);
  let sum = 0;

  for (let i = 0; i < 9; i++) {
    const adjusted = (digits[i] + 9 - i) % 10;
    let weighted = (adjusted * 2 ** (9 - i)) % 9;
    if (adjusted !== 0 && weighted === 0) weighted = 9;
    sum += weighted;
  }

  return digits[9] === (10 - (sum % 10)) % 10;
}

export function validateClientRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  const kind = String(row.kind ?? "").trim();
  if (kind !== "person" && kind !== "organization") {
    errors.push("kind must be 'person' or 'organization'");
  }
  const displayName = String(row.displayName ?? "").trim();
  if (!displayName) {
    errors.push("displayName is required");
  }
  const vkn = String(row.vkn ?? "").trim();
  if (vkn) {
    if (kind === "person" && !validateTckn(vkn)) {
      errors.push("TCKN is invalid");
    } else if (kind === "organization" && !validateVkn(vkn)) {
      errors.push("VKN is invalid");
    }
  }
  return errors;
}

export function validateMatterRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "clientId", errors);
  validateOptionalUuid(row, "ownerUserId", errors);
  if (!String(row.title ?? "").trim()) {
    errors.push("title is required");
  }
  const kind = String(row.kind ?? "").trim();
  if (!MATTER_KINDS.has(kind as MatterKind)) {
    errors.push("kind must be litigation/advisory/mediation/enforcement");
  }
  return errors;
}

function validatePartyRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "matterId", errors);
  validateOptionalUuid(row, "clientId", errors);
  if (!String(row.displayName ?? "").trim()) {
    errors.push("displayName is required");
  }
  const role = String(row.role ?? "").trim();
  if (!PARTY_ROLES.has(role as PartyRole)) {
    errors.push("role is invalid");
  }
  return errors;
}

function validateDeadlineRow(row: Record<string, unknown>): string[] {
  const errors: string[] = [];
  validateRequiredUuid(row, "matterId", errors);
  if (!String(row.label ?? "").trim()) {
    errors.push("label is required");
  }
  const dueAt = String(row.dueAt ?? "").trim();
  if (!dueAt || Number.isNaN(Date.parse(dueAt))) {
    errors.push("dueAt must be a valid date");
  }
  const source = String(row.source ?? "manual").trim();
  if (!DEADLINE_SOURCES.has(source as DeadlineSource)) {
    errors.push("source is invalid");
  }
  return errors;
}

export function validateImportRow(entity: ImportEntity, row: Record<string, unknown>): string[] {
  switch (entity) {
    case "client":
      return validateClientRow(row);
    case "matter":
      return validateMatterRow(row);
    case "party":
      return validatePartyRow(row);
    case "deadline":
      return validateDeadlineRow(row);
  }
}

export function dedupeKey(entity: ImportEntity, row: Record<string, unknown>): string | undefined {
  switch (entity) {
    case "client": {
      const vkn = String(row.vkn ?? "").trim();
      const name = String(row.displayName ?? "")
        .trim()
        .toLowerCase();
      if (vkn) return `client:vkn:${vkn}`;
      if (name) return `client:name:${name}`;
      return undefined;
    }
    case "matter": {
      const ref = String(row.referenceCode ?? "").trim();
      if (ref) return `matter:ref:${ref}`;
      return undefined;
    }
    case "party": {
      const matterId = String(row.matterId ?? "").trim();
      const name = String(row.displayName ?? "")
        .trim()
        .toLowerCase();
      const role = String(row.role ?? "")
        .trim()
        .toLowerCase();
      if (matterId && name && role) return `party:${matterId}:${name}:${role}`;
      return undefined;
    }
    case "deadline": {
      const matterId = String(row.matterId ?? "").trim();
      const label = String(row.label ?? "")
        .trim()
        .toLowerCase();
      const dueAt = String(row.dueAt ?? "").trim();
      const parsedDueAt = Date.parse(dueAt);
      if (matterId && label && !Number.isNaN(parsedDueAt)) {
        return `deadline:${matterId}:${label}:${new Date(parsedDueAt).toISOString()}`;
      }
      return undefined;
    }
  }
}
