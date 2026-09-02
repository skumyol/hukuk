import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  confidence,
  confidenceWithNerCheck,
  hasPotentialNames,
  mask,
  maskWithNer,
  unmask,
} from "./masking";

const _nerBackup = process.env.NER_PROVIDER;
beforeEach(() => {
  delete process.env.NER_PROVIDER;
});
afterEach(() => {
  if (_nerBackup !== undefined) process.env.NER_PROVIDER = _nerBackup;
});

describe("masking gateway", () => {
  test("masks Turkish phone numbers", () => {
    const text = "İletişim: 0 532 123 45 67";
    const result = mask(text);
    expect(result.masked).not.toContain("0 532 123 45 67");
    expect(result.map).toHaveLength(1);
    expect(result.map[0].type).toBe("phone");
  });

  test("masks valid TCKN", () => {
    // Valid TCKN: 10000000146 (passes checksum)
    const text = "TCKN: 10000000146";
    const result = mask(text);
    expect(result.masked).not.toContain("10000000146");
    expect(result.map.some((e) => e.type === "tckn")).toBe(true);
  });

  test("does not mask invalid TCKN", () => {
    // Invalid: 11 digits but fails checksum
    const text = "TCKN: 12345678901";
    const result = mask(text);
    expect(result.masked).toContain("12345678901");
    expect(result.map.some((e) => e.type === "tckn")).toBe(false);
  });

  test("masks IBAN", () => {
    const text = "IBAN: TR12 3456 7890 1234 5678 9012 3456";
    const result = mask(text);
    expect(result.masked).not.toContain("TR12 3456");
    expect(result.map.some((e) => e.type === "iban")).toBe(true);
  });

  test("masks email addresses", () => {
    const text = "E-posta: avukat@example.com.tr";
    const result = mask(text);
    expect(result.masked).not.toContain("avukat@example.com.tr");
    expect(result.map.some((e) => e.type === "email")).toBe(true);
  });

  test("masks VKN (10 digits)", () => {
    const text = "VKN: 1234567890";
    const result = mask(text);
    expect(result.masked).not.toContain("1234567890");
    expect(result.map.some((e) => e.type === "vkn")).toBe(true);
  });

  test("masks license plates", () => {
    const text = "Araç plakası: 06 ABC 123";
    const result = mask(text);
    expect(result.map.some((e) => e.type === "plate")).toBe(true);
  });

  test("masks multiple PII types in one text", () => {
    const text = "Müvekkil TCKN: 10000000146, telefon: 0 532 123 45 67, e-posta: test@test.com";
    const result = mask(text);
    expect(result.map.length).toBeGreaterThanOrEqual(3);
    expect(result.masked).not.toContain("10000000146");
    expect(result.masked).not.toContain("0 532 123 45 67");
    expect(result.masked).not.toContain("test@test.com");
  });

  test("unmask restores original text", () => {
    const text = "TCKN: 10000000146 ve telefon 0 532 123 45 67";
    const result = mask(text);
    const restored = unmask(result.masked, result.map);
    expect(restored).toBe(text);
  });

  test("unmask handles multiple entries", () => {
    const text = "IBAN: TR12 3456 7890 1234 5678 9012 3456, email: a@b.com";
    const result = mask(text);
    const restored = unmask(result.masked, result.map);
    expect(restored).toBe(text);
  });

  test("confidence is 1.0 when no PII found", () => {
    const result = mask("Bu metinde PII yoktur.");
    expect(confidence(result.map)).toBe(1.0);
  });

  test("confidence is high for structured PII", () => {
    const text = "TCKN: 10000000146";
    const result = mask(text);
    expect(confidence(result.map)).toBeGreaterThanOrEqual(0.9);
  });

  test("does not mask public legal text", () => {
    const text = "Madde 123: Davacı, davanın açılması için 10 gün süre verilir.";
    const result = mask(text);
    expect(result.map).toHaveLength(0);
    expect(result.masked).toBe(text);
  });

  test("placeholders are unique", () => {
    const text = "TCKN1: 10000000146 TCKN2: 20000000144";
    const result = mask(text);
    // Both should be masked with different placeholders
    const placeholders = result.map.map((e) => e.placeholder);
    expect(new Set(placeholders).size).toBe(placeholders.length);
  });
});

describe("hasPotentialNames", () => {
  test("detects Turkish names (capitalized word pairs)", () => {
    expect(hasPotentialNames("Davacı Ahmet Yılmaz talep etti")).toBe(true);
    expect(hasPotentialNames("Vekil Ayşe Fatma imzaladı")).toBe(true);
  });

  test("does not flag single capitalized words at sentence start", () => {
    expect(hasPotentialNames("Dava açma süresi 10 gündür")).toBe(false);
  });

  test("handles Turkish characters", () => {
    expect(hasPotentialNames("Şahit Ömer Çelik ifade verdi")).toBe(true);
  });
});

describe("confidenceWithNerCheck", () => {
  test("returns 1.0 for empty map with no names", () => {
    expect(confidenceWithNerCheck([], "Dava açma süresi 10 gündür")).toBe(1.0);
  });

  test("lowers confidence when NER unavailable and names detected", () => {
    // NER_PROVIDER cleared in beforeEach, so isNerAvailable() returns false
    const result = confidenceWithNerCheck([], "Davacı Ahmet Yılmaz talep etti");
    expect(result).toBeLessThan(0.85);
  });
});

describe("maskWithNer", () => {
  test("returns regex-only result when NER unavailable", async () => {
    const text = "TCKN: 10000000146";
    const result = await maskWithNer(text);
    expect(result.masked).not.toContain("10000000146");
    expect(result.map).toHaveLength(1);
  });

  test("handles text with no PII", async () => {
    const text = "Dava açma süresi 10 gündür";
    const result = await maskWithNer(text);
    expect(result.masked).toBe(text);
    expect(result.map).toHaveLength(0);
  });
});
