import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { setNerProvider } from "../providers";
import { StubNerProvider } from "../providers/ner/stub";
import { maskPreview } from "./masking-preview";

const originalNerProvider = process.env.NER_PROVIDER;

beforeEach(() => {
  process.env.NER_PROVIDER = "stub";
  setNerProvider(new StubNerProvider());
});

afterEach(() => {
  if (originalNerProvider === undefined) delete process.env.NER_PROVIDER;
  else process.env.NER_PROVIDER = originalNerProvider;
  setNerProvider(new StubNerProvider());
});

describe("maskPreview", () => {
  test("returns public routing for messages without matterId", async () => {
    const result = await maskPreview({ message: "HMK m.106 nedir?" });
    expect(result.dataClass).toBe("public");
    expect(result.routingHint).toBe("public");
    expect(result.maskMap).toEqual([]);
    expect(result.thresholdPassed).toBe(true);
    expect(result.masked).toBe("HMK m.106 nedir?");
  });

  test("detects structured PII (TCKN, phone, email) for private data", async () => {
    const msg =
      "Müvekkil Ahmet Yılmaz, TCKN: 10000000146, telefon: 0532 123 45 67, email: test@example.com hakkında dava açılacak.";
    const result = await maskPreview({
      message: msg,
      matterId: "00000000-0000-0000-0000-000000000001",
    });
    expect(result.dataClass).toBe("private");
    expect(result.piiTypes.length).toBeGreaterThan(0);
    const types = result.piiTypes.map((p) => p.type);
    expect(types).toContain("tckn");
    expect(types).toContain("phone");
    expect(types).toContain("email");
    expect(result.masked).not.toContain("10000000146");
    expect(result.masked).not.toContain("test@example.com");
  });

  test("returns confidence and threshold result", async () => {
    const msg = "Dava dosyası hakkında bilgi.";
    const result = await maskPreview({
      message: msg,
      matterId: "00000000-0000-0000-0000-000000000002",
    });
    expect(result.dataClass).toBe("private");
    expect(result.confidence).toBeGreaterThanOrEqual(0);
    expect(result.confidence).toBeLessThanOrEqual(1);
    expect(typeof result.thresholdPassed).toBe("boolean");
  });

  test("empty PII returns high confidence for private data", async () => {
    const msg = "Bu dosyada yeterli delil var mı?";
    const result = await maskPreview({
      message: msg,
      matterId: "00000000-0000-0000-0000-000000000003",
    });
    expect(result.dataClass).toBe("private");
    expect(result.piiTypes).toEqual([]);
    expect(result.maskMap).toEqual([]);
    expect(result.masked).toBe(msg);
  });

  test("IBAN detection in private data", async () => {
    const msg = "Müvekkil IBAN: TR12000123456789012345678901 ile ödeme yapıldı.";
    const result = await maskPreview({
      message: msg,
      matterId: "00000000-0000-0000-0000-000000000004",
    });
    expect(result.dataClass).toBe("private");
    const types = result.piiTypes.map((p) => p.type);
    expect(types).toContain("iban");
    expect(result.masked).not.toContain("TR12");
  });
});
