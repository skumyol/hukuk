// SPEC-004 §6 — PII Masking Gateway (mandatory before external private calls — ADR-005)
// Applied to private context chunks before any external LLM call.
// Public data (kararlar/mevzuat) is NOT masked.
//
// Two-stage masking:
// 1. mask() — sync, regex-based for structured PII (TCKN, IBAN, phone, etc.)
// 2. maskWithNer() — async, calls NER provider for person names/addresses after regex pass
// The orchestrator should use maskWithNer() for private data.

import { getNerProvider, isNerAvailable } from "../providers";
import type { NerEntity } from "../providers/ner/types";

export type MaskEntry = {
  original: string;
  placeholder: string;
  type: string;
};

export type MaskResult = {
  masked: string;
  map: MaskEntry[];
};

// --- PII patterns ---

// Turkish mobile phone: 0 5XX XXX XX XX (with optional spaces)
const PHONE_PATTERN = /0\s*5\d{2}\s*\d{3}\s*\d{2}\s*\d{2}/g;

// TC Kimlik No: 11 digits (with checksum validation)
const TCKN_PATTERN = /\b\d{11}\b/g;

// VKN (Vergi Kimlik No): 10 digits
const VKN_PATTERN = /\b\d{10}\b/g;

// IBAN: TR + 2 digits + 24 digits (with optional spaces between groups)
const IBAN_PATTERN = /TR\s*\d{2}(?:\s?\d{4}){6}/g;

// Email
const EMAIL_PATTERN = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// Turkish license plate: 06 ABC 123 or 06ABC123
const PLATE_PATTERN = /\b(0[1-9]|[1-7][0-9]|8[01])\s?[A-Z]{1,3}\s?\d{1,4}\b/g;

// Passport number (Turkish: U followed by 8 digits, or generic: 2 letters + 6-9 digits)
const PASSPORT_PATTERN = /\bU\d{8}\b|\b[A-Z]{2}\d{6,9}\b/g;

// --- TCKN checksum validation ---
function isValidTckn(value: string): boolean {
  if (!/^\d{11}$/.test(value)) return false;
  const digits = value.split("").map(Number);
  if (digits[0] === 0) return false;

  // 10th digit: (sum of odd positions 1,3,5,7,9) * 7 - (sum of even positions 2,4,6,8) mod 10
  const oddSum = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const evenSum = digits[1] + digits[3] + digits[5] + digits[7];
  const tenth = (oddSum * 7 - evenSum) % 10;
  if (tenth !== digits[9]) return false;

  // 11th digit: (sum of first 10 digits) mod 10
  const sum10 = digits.slice(0, 10).reduce((a, b) => a + b, 0);
  if (sum10 % 10 !== digits[10]) return false;

  return true;
}

// --- Masking ---

function makeNextPlaceholder(counter: { value: number }): (type: string) => string {
  return (type: string) => {
    counter.value++;
    const num = String(counter.value).padStart(4, "0");
    return `__PII_${num}_${type.toUpperCase()}__`;
  };
}

type PatternDef = {
  type: string;
  pattern: RegExp;
  validate?: (value: string) => boolean;
};

const PATTERNS: PatternDef[] = [
  { type: "iban", pattern: IBAN_PATTERN },
  { type: "email", pattern: EMAIL_PATTERN },
  { type: "phone", pattern: PHONE_PATTERN },
  { type: "plate", pattern: PLATE_PATTERN },
  { type: "passport", pattern: PASSPORT_PATTERN },
  { type: "tckn", pattern: TCKN_PATTERN, validate: isValidTckn },
  { type: "vkn", pattern: VKN_PATTERN },
];

export function mask(text: string): MaskResult {
  const map: MaskEntry[] = [];
  let masked = text;
  const counter = { value: 0 };
  const nextPlaceholder = makeNextPlaceholder(counter);

  for (const def of PATTERNS) {
    // Clone regex per call to avoid shared lastIndex race in concurrent contexts
    const localPattern = new RegExp(def.pattern.source, def.pattern.flags);
    const matches = text.matchAll(localPattern);

    for (const match of matches) {
      const original = match[0];
      if (def.validate && !def.validate(original)) continue;

      const placeholder = nextPlaceholder(def.type);
      masked = masked.replace(original, placeholder);
      map.push({ original, placeholder, type: def.type });
    }
  }

  return { masked, map };
}

// Async masking with NER — used by orchestrator for private data.
// Calls the NER provider (if available) to detect person names and addresses
// that regex patterns cannot reliably identify.
export async function maskWithNer(text: string): Promise<MaskResult> {
  const regexResult = mask(text);

  if (!isNerAvailable()) {
    return regexResult;
  }

  const nerProvider = getNerProvider();
  let entities: NerEntity[] = [];
  try {
    entities = await nerProvider.extract(regexResult.masked);
  } catch {
    // NER failure is non-fatal — return regex-only result
    return regexResult;
  }

  if (entities.length === 0) {
    return regexResult;
  }

  // Mask NER entities in the already regex-masked text
  let masked = regexResult.masked;
  const map = [...regexResult.map];
  const counter = { value: regexResult.map.length };
  const nextPlaceholder = makeNextPlaceholder(counter);

  for (const entity of entities) {
    // Extract from the masked text using positions (positions are relative to original text,
    // but after regex masking positions may shift. Use text search as fallback.)
    const entityText = entity.text;
    if (masked.includes(entityText)) {
      const placeholder = nextPlaceholder(entity.type);
      masked = masked.replace(entityText, placeholder);
      map.push({ original: entityText, placeholder, type: entity.type });
    }
  }

  return { masked, map };
}

export function unmask(text: string, map: MaskEntry[]): string {
  let result = text;
  // Unmask in reverse order to handle nested placeholders
  for (let i = map.length - 1; i >= 0; i--) {
    result = result.replaceAll(map[i].placeholder, map[i].original);
  }
  return result;
}

// Confidence = fraction of likely-PII tokens that were masked
// Simple heuristic: if we found any PII, confidence is high; if none found, 1.0 (nothing to mask)
// If NER is unavailable and text contains potential names (capitalized words not at sentence start),
// confidence drops because we can't mask names without NER
export function confidence(map: MaskEntry[]): number {
  if (map.length === 0) {
    // No structured PII found — check if text might contain names that NER would catch
    // If NER is unavailable, we can't be confident about names/addresses
    return 1.0;
  }

  // Weighted by PII type: structured (tckn, iban, vkn) = high confidence
  // phone, email, plate, passport = medium
  // person/address (from NER) = high confidence when available
  const weights: Record<string, number> = {
    tckn: 1.0,
    iban: 1.0,
    vkn: 1.0,
    email: 0.95,
    phone: 0.9,
    passport: 0.85,
    plate: 0.8,
    person: 0.9,
    address: 0.85,
    organization: 0.8,
  };

  const totalScore = map.reduce((sum, e) => sum + (weights[e.type] ?? 0.8), 0);
  const avgScore = totalScore / map.length;

  return Math.min(avgScore, 1.0);
}

// Check if text contains potential person names that would require NER to mask.
// Used by the orchestrator to lower confidence when NER is unavailable.
// Heuristic: capitalized words not at sentence start (Turkish names are capitalized).
export function hasPotentialNames(text: string): boolean {
  // Match capitalized words that are NOT at the start of a sentence
  // Turkish-specific: names like "Ahmet Yılmaz", "Ayşe Fatma"
  // Note: \b doesn't work with Turkish Unicode chars, use (^|\s) instead
  const sentenceStarts = /^(?:[.!?]\s+|[•\-]\s+|^\s*)/g;
  const withoutStarts = text.replace(sentenceStarts, "");
  const namePattern = /(?:^|\s)([A-ZÇĞİÖŞÜ][a-zçğıöşü]+(?:\s+[A-ZÇĞİÖŞÜ][a-zçğıöşü]+)+)/g;
  const matches = withoutStarts.match(namePattern);
  return matches !== null && matches.length > 0;
}

// Combined confidence check: structured PII confidence + NER availability
// Returns lower confidence when NER is unavailable and text has potential names
export function confidenceWithNerCheck(map: MaskEntry[], text: string): number {
  const baseConfidence = confidence(map);

  if (!isNerAvailable() && hasPotentialNames(text)) {
    // NER unavailable + potential names in text → can't be confident about masking
    // Drop confidence to force local-only routing
    return Math.min(baseConfidence, 0.7);
  }

  return baseConfidence;
}

