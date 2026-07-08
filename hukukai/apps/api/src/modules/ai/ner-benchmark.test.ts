// NER/PII masking quality benchmark — Turkish legal text golden cases
// Validates that the regex masking layer correctly detects all structured PII types
// found in realistic Turkish legal documents. When NER is available (ollama),
// the NER layer is also benchmarked against person/address golden entities.
//
// This benchmark serves as the Mode 1 → Mode 2 transition quality gate for the
// masking gateway (SPEC-004 §6, ADR-005).

import { afterEach, describe, expect, test } from "bun:test";
import { mask, maskWithNer, unmask } from "./masking";
import { isNerAvailable } from "../providers";
import type { NerEntity } from "../providers/ner/types";

// Force NER_PROVIDER=stub so tests don't call live Ollama from .env leakage
const _nerBackup = process.env.NER_PROVIDER;
delete process.env.NER_PROVIDER;
afterEach(() => { if (_nerBackup !== undefined) process.env.NER_PROVIDER = _nerBackup; });

type GoldenCase = {
  id: string;
  description: string;
  text: string;
  expectedTypes: string[];
  expectedCount: number;
  mustNotContain: string[];
};

const GOLDEN_CASES: GoldenCase[] = [
  {
    id: "G01-petition-header",
    description: "Dilekçe başlığı — TCKN + phone + email",
    text: "Davacı: Ahmet Yılmaz, TCKN: 10000000146, telefon: 0 532 123 45 67, e-posta: a.yilmaz@example.com.tr",
    expectedTypes: ["tckn", "phone", "email"],
    expectedCount: 3,
    mustNotContain: ["10000000146", "0 532 123 45 67", "a.yilmaz@example.com.tr"],
  },
  {
    id: "G02-iban-payment",
    description: "İcra dosyası — IBAN + VKN",
    text: "Borçlu firma VKN: 1234567890, ödeme IBAN: TR12 3456 7890 1234 5678 9012 3456",
    expectedTypes: ["vkn", "iban"],
    expectedCount: 2,
    mustNotContain: ["1234567890", "TR12 3456"],
  },
  {
    id: "G03-vehicle-plate",
    description: "Trafik kazası — plaka + TCKN",
    text: "Şüpheli araç plakası 06 ABC 123, sürücü TCKN: 10000000214",
    expectedTypes: ["plate", "tckn"],
    expectedCount: 2,
    mustNotContain: ["06 ABC 123", "10000000214"],
  },
  {
    id: "G04-passport-foreign",
    description: "Yabancı müvekkil — pasaport + telefon",
    text: "Müvekkil pasaport no: U12345678, telefon: 0 533 987 65 43",
    expectedTypes: ["passport", "phone"],
    expectedCount: 2,
    mustNotContain: ["U12345678", "0 533 987 65 43"],
  },
  {
    id: "G05-multiple-tckn",
    description: "Çoklu TCKN — davacı + davalı",
    text: "Davacı TCKN: 10000000146, davalı TCKN: 10000000214",
    expectedTypes: ["tckn", "tckn"],
    expectedCount: 2,
    mustNotContain: ["10000000146", "10000000214"],
  },
  {
    id: "G06-public-text-no-pii",
    description: "Mevzuat metni — PII yok",
    text: "Madde 123: Davacı, davanın açılması için 10 gün süre verilir. Bu süre hak düşürücü niteliktedir.",
    expectedTypes: [],
    expectedCount: 0,
    mustNotContain: [],
  },
  {
    id: "G07-court-document",
    description: "Mahkeme belgesi — TCKN + IBAN + telefon + e-posta",
    text: "Bilirkişi TCKN: 10000000146, ücret IBAN: TR99 8888 7777 6666 5555 4444 3333, tel: 0 542 111 22 33, mail: bilirkisi@mahkeme.gov.tr",
    expectedTypes: ["tckn", "iban", "phone", "email"],
    expectedCount: 4,
    mustNotContain: ["10000000146", "TR99 8888", "0 542 111 22 33", "bilirkisi@mahkeme.gov.tr"],
  },
  {
    id: "G08-invalid-tckn-not-masked",
    description: "Geçersiz TCKN maskelenmemeli",
    text: "Hatalı TCKN: 12345678901 (checksum geçersiz)",
    expectedTypes: [],
    expectedCount: 0,
    mustNotContain: [],
  },
  {
    id: "G09-mixed-pii-and-public",
    description: "Karma metin — PII + public legal text",
    text: "HMK m.93 uyarınca davacı TCKN: 10000000146 tarafından istinaf başvurusu yapılmıştır. İrtibat: 0 532 000 00 00",
    expectedTypes: ["tckn", "phone"],
    expectedCount: 2,
    mustNotContain: ["10000000146", "0 532 000 00 00"],
  },
  {
    id: "G10-icra-enforcement",
    description: "İcra dosyası — VKN + IBAN + plaka",
    text: "Borçlu VKN: 9876543210, banka IBAN: TR33 2222 1111 0000 9999 8888 7777, araç 34 XYZ 567",
    expectedTypes: ["vkn", "iban", "plate"],
    expectedCount: 3,
    mustNotContain: ["9876543210", "TR33 2222", "34 XYZ 567"],
  },
];

describe("NER/PII masking quality benchmark", () => {
  test("golden case suite covers all structured PII types", () => {
    const allTypes = new Set(GOLDEN_CASES.flatMap((c) => c.expectedTypes));
    const requiredTypes = new Set(["tckn", "iban", "phone", "email", "vkn", "plate", "passport"]);
    for (const required of requiredTypes) {
      expect(allTypes.has(required)).toBe(true);
    }
  });

  for (const testCase of GOLDEN_CASES) {
    test(`regex masking: ${testCase.id} — ${testCase.description}`, () => {
      const result = mask(testCase.text);

      // Check expected count
      expect(result.map.length).toBe(testCase.expectedCount);

      // Check expected types are present
      for (const expectedType of testCase.expectedTypes) {
        expect(result.map.some((e) => e.type === expectedType)).toBe(true);
      }

      // Check PII is not present in masked text
      for (const mustNotContain of testCase.mustNotContain) {
        expect(result.masked).not.toContain(mustNotContain);
      }

      // Round-trip: unmask should restore original
      const restored = unmask(result.masked, result.map);
      expect(restored).toBe(testCase.text);
    });
  }

  test("no false positives on public legal text", () => {
    const publicTexts = [
      "Madde 93: İstinaf süresi iki haftadır.",
      "Temyiz incelemesi Yargıtay 3. Hukuk Dairesi'nde yapılır.",
      "İİK m.62 uyarınca haciz bildirimi yapılır.",
      "Avukatlık Ücreti 2026 yılı tarifesine göre belirlenir.",
    ];
    for (const text of publicTexts) {
      const result = mask(text);
      expect(result.map).toHaveLength(0);
      expect(result.masked).toBe(text);
    }
  });

  test("all golden case masked texts are round-trip safe", () => {
    for (const testCase of GOLDEN_CASES) {
      const result = mask(testCase.text);
      const restored = unmask(result.masked, result.map);
      expect(restored).toBe(testCase.text);
    }
  });

  // NER-dependent tests — only run when NER provider is available
  const nerAvailable = isNerAvailable();

  const NER_GOLDEN_CASES: Array<{
    id: string;
    text: string;
    expectedEntities: Array<{ text: string; type: string }>;
  }> = [
    {
      id: "N01-person-name",
      text: "Davacı Ahmet Yılmaz tarafından açılan davada",
      expectedEntities: [{ text: "Ahmet Yılmaz", type: "person" }],
    },
    {
      id: "N02-multiple-persons",
      text: "Davacı Ayşe Fatma ile davalı Mehmet Çelik arasında",
      expectedEntities: [
        { text: "Ayşe Fatma", type: "person" },
        { text: "Mehmet Çelik", type: "person" },
      ],
    },
    {
      id: "N03-address",
      text: "Müvekkilin adresi Çankaya, Ankara olarak kayıtlıdır",
      expectedEntities: [{ text: "Çankaya, Ankara", type: "address" }],
    },
  ];

  if (nerAvailable) {
    describe("NER provider golden cases (NER available)", () => {
      for (const testCase of NER_GOLDEN_CASES) {
        test(`NER detection: ${testCase.id}`, async () => {
          const result = await maskWithNer(testCase.text);
          for (const expected of testCase.expectedEntities) {
            const found = result.map.some(
              (e) => e.type === expected.type && e.original.includes(expected.text),
            );
            expect(found).toBe(true);
          }
        });
      }
    });
  } else {
    test("NER golden cases skipped (NER_PROVIDER=stub)", () => {
      expect(nerAvailable).toBe(false);
    });
  }
});
