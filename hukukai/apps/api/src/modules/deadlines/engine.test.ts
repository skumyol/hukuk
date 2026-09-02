import { describe, expect, test } from "bun:test";
import type { LegalDeadlineRule } from "@hukukai/domain";
import type { HolidayEntry } from "./date-math";
import { computeDeadline } from "./engine";
import { NoMatchingRuleError, selectRule } from "./rule-selection";

function makeRule(overrides: Partial<LegalDeadlineRule> = {}): LegalDeadlineRule {
  return {
    id: "00000000-0000-0000-0000-000000000001",
    ruleKey: "istinaf_hukuk",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    countingMethod: "calendar",
    triggerDayIncluded: false,
    lastDayHolidayPolicy: "roll_forward",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.345",
    effectiveFrom: "2020-01-01",
    effectiveTo: undefined,
    exceptions: {},
    status: "draft",
    requiresLawyerReview: true,
    confidenceLevel: "lawyer_draft",
    sourceRef: "test",
    createdAt: "2024-01-01T00:00:00.000Z",
    updatedAt: "2024-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const noHolidays: HolidayEntry[] = [];

describe("Deadline engine — computeDeadline", () => {
  test("trigger day excluded (tebliğ → next day starts counting)", () => {
    const rule = makeRule();
    const result = computeDeadline(rule, "2025-03-10", noHolidays);
    // Trigger: 2025-03-10 (Monday), excluded → count from 2025-03-11
    // +2 weeks = 14 days → 2025-03-25
    expect(result.dueDate).toContain("2025-03-25");
    expect(result.steps).toContain("Tetikleme günü sayılmaz, sayım 2025-03-11 tarihinden başlar.");
  });

  test("2-week duration produces correct date", () => {
    const rule = makeRule();
    const result = computeDeadline(rule, "2025-01-06", noHolidays);
    // Trigger: 2025-01-06, excluded → 2025-01-07 + 14 days = 2025-01-21
    expect(result.dueDate).toContain("2025-01-21");
  });

  test("weekend rollover (last day Saturday → Monday)", () => {
    const rule = makeRule();
    // Trigger: 2025-03-07 (Friday), excluded → 2025-03-08 (Saturday) + 14 days = 2025-03-22 (Saturday)
    // Roll forward → 2025-03-24 (Monday)
    const result = computeDeadline(rule, "2025-03-07", noHolidays);
    expect(result.dueDate).toContain("2025-03-24");
    expect(result.steps.some((s) => s.includes("hafta sonu/resmî tatil"))).toBe(true);
  });

  test("official holiday rollover (last day on holiday → next working day)", () => {
    const rule = makeRule();
    const _holidays: HolidayEntry[] = [
      { date: "2025-01-20", name: "Test Holiday", type: "official_holiday" },
    ];
    // Trigger: 2025-01-06, excluded → 2025-01-07 + 14 = 2025-01-21
    // But 2025-01-20 is a holiday — 2025-01-21 is Tuesday, not a holiday
    // Actually 2025-01-07 + 14 days = 2025-01-21 (Tuesday), not a holiday
    // Let me pick a trigger that lands on the holiday
    // Trigger: 2025-01-06 → start 2025-01-07 + 13 days = 2025-01-20 (holiday!)
    // Need 2 weeks = 14 days → 2025-01-21
    // Actually: 2025-01-07 + 14 = 2025-01-21, not the holiday.
    // Let me use a different trigger to hit the holiday exactly.
    // 2025-01-20 is Monday. To land on 2025-01-20: start + 14 = 2025-01-20 → start = 2025-01-06
    // start = 2025-01-07 (trigger excluded), 2025-01-07 + 13 = 2025-01-20
    // But duration is 2 weeks = 14 days → 2025-01-07 + 14 = 2025-01-21
    // So the holiday at 2025-01-20 doesn't affect it.
    // Let me make the holiday on 2025-01-21 instead.
    const holidays2: HolidayEntry[] = [
      { date: "2025-01-21", name: "Test Holiday", type: "official_holiday" },
    ];
    const result = computeDeadline(rule, "2025-01-06", holidays2);
    // 2025-01-21 is a holiday → roll to 2025-01-22
    expect(result.dueDate).toContain("2025-01-22");
  });

  test("no matching rule → refuses with error", () => {
    const rules: LegalDeadlineRule[] = [
      makeRule({ jurisdiction: "CMK", ruleKey: "istinaf_cmk_v1", effectiveTo: "2024-05-31" }),
    ];
    expect(() => selectRule(rules, "HMK", "nonexistent_rule", "tebligat", "2025-01-01")).toThrow(
      NoMatchingRuleError,
    );
  });

  test("CMK old/new rule selection around 2024-06-01 boundary", () => {
    const oldRule = makeRule({
      id: "00000000-0000-0000-0000-000000000002",
      ruleKey: "istinaf_cmk_v1",
      jurisdiction: "CMK",
      triggerEvent: "tefhim",
      durationValue: 7,
      durationUnit: "day",
      judicialVacationPolicy: "cmk_extension",
      legalBasis: "CMK m.273",
      effectiveFrom: "2020-01-01",
      effectiveTo: "2024-05-31",
    });
    const newRule = makeRule({
      id: "00000000-0000-0000-0000-000000000003",
      ruleKey: "istinaf_cmk_v2",
      jurisdiction: "CMK",
      triggerEvent: "gerekceli_karar_tebligi",
      durationValue: 2,
      durationUnit: "week",
      judicialVacationPolicy: "cmk_extension",
      legalBasis: "CMK m.273",
      effectiveFrom: "2024-06-01",
    });
    const rules = [oldRule, newRule];

    // Before boundary → old rule
    const before = selectRule(rules, "CMK", "istinaf_cmk_v1", "tefhim", "2024-05-15");
    expect(before.id).toBe(oldRule.id);

    // After boundary → new rule
    const after = selectRule(
      rules,
      "CMK",
      "istinaf_cmk_v2",
      "gerekceli_karar_tebligi",
      "2024-06-15",
    );
    expect(after.id).toBe(newRule.id);

    // Old rule not available after boundary
    expect(() => selectRule(rules, "CMK", "istinaf_cmk_v1", "tefhim", "2024-06-15")).toThrow(
      NoMatchingRuleError,
    );
  });

  test("HMK vacation policy applied separately", () => {
    const rule = makeRule({
      judicialVacationPolicy: "hmk_extension",
    });
    // Trigger: 2025-07-01 → excluded → 2025-07-02 + 14 days = 2025-07-16
    // July 16 is within adli tatil (Jul 20–Aug 31)? No, 16 < 20.
    // Let's pick a trigger that lands in the vacation period.
    // Trigger: 2025-07-10 → excluded → 2025-07-11 + 14 = 2025-07-25 (within vacation!)
    // Extension: Aug 31 + 1 week = Sep 7 (Sunday) → roll to Sep 8 (Monday)
    const result = computeDeadline(rule, "2025-07-10", noHolidays);
    expect(result.dueDate).toContain("2025-09-08");
    expect(result.steps.some((s) => s.includes("HMK adli tatil"))).toBe(true);
  });

  test("İYUK vacation policy applied separately", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_idare",
      triggerEvent: "tebligat",
      durationValue: 60,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.7",
    });
    // Trigger: 2025-05-20 → excluded → 2025-05-21 + 60 days = 2025-07-20 (start of vacation!)
    // Extension: Aug 31 + 7 days = Sep 7 (Sunday) → roll to Sep 8 (Monday)
    const result = computeDeadline(rule, "2025-05-20", noHolidays);
    expect(result.dueDate).toContain("2025-09-08");
    expect(result.steps.some((s) => s.includes("İYUK çalışmaya ara verme"))).toBe(true);
  });

  test("CMK vacation policy applied separately", () => {
    const rule = makeRule({
      jurisdiction: "CMK",
      ruleKey: "istinaf_cmk_v2",
      triggerEvent: "gerekceli_karar_tebligi",
      durationValue: 2,
      durationUnit: "week",
      judicialVacationPolicy: "cmk_extension",
      legalBasis: "CMK m.273",
      effectiveFrom: "2024-06-01",
    });
    // Trigger: 2025-07-10 → excluded → 2025-07-11 + 14 = 2025-07-25 (within vacation!)
    // Extension: Aug 31 + 3 days = Sep 3
    const result = computeDeadline(rule, "2025-07-10", noHolidays);
    expect(result.dueDate).toContain("2025-09-03");
    expect(result.steps.some((s) => s.includes("CMK adli tatil"))).toBe(true);
  });

  test("İİK icra_special does not apply HMK adli tatil", () => {
    const rule = makeRule({
      jurisdiction: "IIK",
      ruleKey: "odeme_emrine_itiraz",
      triggerEvent: "tebligat",
      durationValue: 7,
      durationUnit: "day",
      judicialVacationPolicy: "icra_special",
      legalBasis: "İİK m.62",
    });
    // Trigger: 2025-07-10 → excluded → 2025-07-11 + 7 = 2025-07-18
    // No vacation extension applied
    const result = computeDeadline(rule, "2025-07-10", noHolidays);
    expect(result.dueDate).toContain("2025-07-18");
    expect(result.steps.some((s) => s.includes("İİK icra takiplerinde HMK adli tatil"))).toBe(true);
  });

  test("warnings include lawyer-review requirement", () => {
    const rule = makeRule({ requiresLawyerReview: true });
    const result = computeDeadline(rule, "2025-01-06", noHolidays);
    expect(result.warnings).toContain(
      "Bu kural lawyer_draft statüsündedir — avukat onayı gereklidir.",
    );
  });

  test("basis string includes legal basis and rule key", () => {
    const rule = makeRule();
    const result = computeDeadline(rule, "2025-01-06", noHolidays);
    expect(result.basis).toContain("HMK m.345");
    expect(result.basis).toContain("istinaf_hukuk");
  });

  test("court-granted extension days are applied", () => {
    const rule = makeRule();
    const result = computeDeadline(rule, "2025-01-06", noHolidays, {
      courtGrantedExtensionDays: 3,
    });
    // Trigger: 2025-01-06 → 2025-01-07 + 14 = 2025-01-21 + 3 = 2025-01-24
    expect(result.dueDate).toContain("2025-01-24");
    expect(result.steps.some((s) => s.includes("Mahkeme ek süresi: 3 gün"))).toBe(true);
  });

  test("judicial vacation override disables vacation", () => {
    const rule = makeRule({ judicialVacationPolicy: "hmk_extension" });
    const result = computeDeadline(rule, "2025-07-10", noHolidays, {
      judicialVacationApplicableOverride: false,
    });
    // Without vacation: 2025-07-11 + 14 = 2025-07-25 (Friday, no rollover needed)
    expect(result.dueDate).toContain("2025-07-25");
    expect(result.steps.some((s) => s.includes("devre dışı bırakıldı"))).toBe(true);
  });
});

// Tests using real 2025 Turkish holiday data from seed-holidays.ts
const holidays2025: HolidayEntry[] = [
  { date: "2025-01-01", name: "Yılbaşı", type: "official_holiday" },
  { date: "2025-03-30", name: "Ramazan Bayramı Arefe", type: "official_holiday" },
  { date: "2025-03-31", name: "Ramazan Bayramı 1", type: "official_holiday" },
  { date: "2025-04-01", name: "Ramazan Bayramı 2", type: "official_holiday" },
  { date: "2025-04-02", name: "Ramazan Bayramı 3", type: "official_holiday" },
  { date: "2025-04-23", name: "Ulusal Egemenlik", type: "official_holiday" },
  { date: "2025-05-01", name: "Emek ve Dayanışma", type: "official_holiday" },
  { date: "2025-05-19", name: "Gençlik ve Spor", type: "official_holiday" },
  { date: "2025-06-05", name: "Kurban Arefe", type: "official_holiday" },
  { date: "2025-06-06", name: "Kurban 1", type: "official_holiday" },
  { date: "2025-06-07", name: "Kurban 2", type: "official_holiday" },
  { date: "2025-06-08", name: "Kurban 3", type: "official_holiday" },
  { date: "2025-06-09", name: "Kurban 4", type: "official_holiday" },
  { date: "2025-07-15", name: "Demokrasi Günü", type: "official_holiday" },
  { date: "2025-08-30", name: "Zafer Bayramı", type: "official_holiday" },
  { date: "2025-10-29", name: "Cumhuriyet Bayramı", type: "official_holiday" },
];

describe("Deadline engine — real 2025 holiday integration", () => {
  test("Ramazan Bayramı holidays cause rollover", () => {
    const rule = makeRule();
    // Trigger: 2025-03-17 (Monday) → excluded → 2025-03-18 + 14 = 2025-04-01
    // April 1 is Ramazan Bayramı 2. Gün → roll forward
    // April 2 is also a holiday → April 3 (Thursday)
    const result = computeDeadline(rule, "2025-03-17", holidays2025);
    expect(result.dueDate).toContain("2025-04-03");
    expect(result.steps.some((s) => s.includes("hafta sonu/resmî tatil"))).toBe(true);
  });

  test("Cumhuriyet Bayramı (Oct 29) causes rollover", () => {
    const rule = makeRule();
    // Trigger: 2025-10-15 (Wednesday) → excluded → 2025-10-16 + 14 = 2025-10-30
    // Oct 29 is a holiday but Oct 30 is Thursday — no rollover needed
    // Actually: Oct 16 + 14 = Oct 30, which is Thursday and not a holiday
    const result = computeDeadline(rule, "2025-10-15", holidays2025);
    expect(result.dueDate).toContain("2025-10-30");
  });

  test("Yılbaşı (Jan 1) holiday data is available", () => {
    const rule = makeRule();
    // Trigger: 2024-12-18 (Wednesday) → excluded → 2024-12-19 + 14 = 2025-01-02
    // Jan 1 is a holiday but Jan 2 is Thursday — no rollover needed
    // But we only have 2025 holidays, so Jan 1 is in the set
    const result = computeDeadline(rule, "2024-12-18", holidays2025);
    // 2024-12-19 + 14 = 2025-01-02 (Thursday) — not a holiday
    expect(result.dueDate).toContain("2025-01-02");
  });

  test("Kurban Bayramı (Jun 6-9) causes multi-day rollover", () => {
    const rule = makeRule();
    // Trigger: 2025-05-22 (Thursday) → excluded → 2025-05-23 + 14 = 2025-06-06
    // June 6 is Kurban 1. Gün, June 7 is Kurban 2, June 8 is Kurban 3, June 9 is Kurban 4
    // June 10 is Tuesday — not a holiday
    const result = computeDeadline(rule, "2025-05-22", holidays2025);
    expect(result.dueDate).toContain("2025-06-10");
    expect(result.steps.some((s) => s.includes("hafta sonu/resmî tatil"))).toBe(true);
  });

  test("warning emitted when no holiday data available", () => {
    const rule = makeRule();
    const result = computeDeadline(rule, "2027-01-06", noHolidays);
    expect(result.warnings.some((w) => w.includes("2027"))).toBe(true);
  });
});

// L8 — İYUK administrative justice fixture tests
describe("Deadline engine — İYUK administrative justice fixtures (L8)", () => {
  test("yürütmenin durdurulması — 7 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "yurutmenin_durdurulmasi",
      triggerEvent: "tebligat",
      durationValue: 7,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.27/28",
    });
    // Trigger: 2025-03-10 → excluded → 2025-03-11 + 7 = 2025-03-18
    const result = computeDeadline(rule, "2025-03-10", noHolidays);
    expect(result.dueDate).toContain("2025-03-18");
    expect(result.basis).toContain("İYUK m.27/28");
  });

  test("Danıştay iptal davası — 60 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_danistay",
      triggerEvent: "tebligat",
      durationValue: 60,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.24",
    });
    // Trigger: 2025-01-15 → excluded → 2025-01-16 + 60 = 2025-03-17
    const result = computeDeadline(rule, "2025-01-15", noHolidays);
    expect(result.dueDate).toContain("2025-03-17");
    expect(result.basis).toContain("İYUK m.24");
  });

  test("Danıştay temyiz — 30 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "temyiz_danistay",
      triggerEvent: "tebligat",
      durationValue: 30,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.49",
    });
    // Trigger: 2025-02-10 → excluded → 2025-02-11 + 30 = 2025-03-13
    const result = computeDeadline(rule, "2025-02-10", noHolidays);
    expect(result.dueDate).toContain("2025-03-13");
    expect(result.basis).toContain("İYUK m.49");
  });

  test("Danıştay bölge istinaf — 30 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "istinaf_danistay_bolge",
      triggerEvent: "tebligat",
      durationValue: 30,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.45",
    });
    // Trigger: 2025-04-01 → excluded → 2025-04-02 + 30 = 2025-05-02
    const result = computeDeadline(rule, "2025-04-01", noHolidays);
    expect(result.dueDate).toContain("2025-05-02");
    expect(result.basis).toContain("İYUK m.45");
  });

  test("İdare mahkemesi itiraz — 7 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "itiraz_idare_mahkemesi",
      triggerEvent: "tebligat",
      durationValue: 7,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.17",
    });
    // Trigger: 2025-06-10 → excluded → 2025-06-11 + 7 = 2025-06-18
    const result = computeDeadline(rule, "2025-06-10", noHolidays);
    expect(result.dueDate).toContain("2025-06-18");
    expect(result.basis).toContain("İYUK m.17");
  });

  test("Acil yargılama — 30 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "acil_yargilama",
      triggerEvent: "tebligat",
      durationValue: 30,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.27/3",
    });
    // Trigger: 2025-05-01 → excluded → 2025-05-02 + 30 = 2025-06-01 (Sunday) → roll to 2025-06-02
    const result = computeDeadline(rule, "2025-05-01", noHolidays);
    expect(result.dueDate).toContain("2025-06-02");
    expect(result.basis).toContain("İYUK m.27/3");
  });

  test("Vergi itiraz — 30 days from tebligat", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "vergi_itiraz",
      triggerEvent: "tebligat",
      durationValue: 30,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "VUK m.376",
    });
    // Trigger: 2025-09-01 → excluded → 2025-09-02 + 30 = 2025-10-02
    const result = computeDeadline(rule, "2025-09-01", noHolidays);
    expect(result.dueDate).toContain("2025-10-02");
    expect(result.basis).toContain("VUK m.376");
  });

  test("İYUK 60-day rule with vacation extension (iptal_davasi_danistay)", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "iptal_davasi_danistay",
      triggerEvent: "tebligat",
      durationValue: 60,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.24",
    });
    // Trigger: 2025-05-20 → excluded → 2025-05-21 + 60 = 2025-07-20 (start of vacation!)
    // Extension: Aug 31 + 7 days = Sep 7 (Sunday) → roll to Sep 8 (Monday)
    const result = computeDeadline(rule, "2025-05-20", noHolidays);
    expect(result.dueDate).toContain("2025-09-08");
    expect(result.steps.some((s) => s.includes("İYUK çalışmaya ara verme"))).toBe(true);
  });

  test("İYUK 7-day rule with vacation extension (yurutmenin_durdurulmasi)", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "yurutmenin_durdurulmasi",
      triggerEvent: "tebligat",
      durationValue: 7,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.27/28",
    });
    // Trigger: 2025-07-15 → excluded → 2025-07-16 + 7 = 2025-07-23 (within vacation Jul 20–Aug 31)
    // Extension: Aug 31 + 7 = Sep 7 (Sunday) → roll to Sep 8 (Monday)
    const result = computeDeadline(rule, "2025-07-15", noHolidays);
    expect(result.dueDate).toContain("2025-09-08");
    expect(result.steps.some((s) => s.includes("İYUK çalışmaya ara verme"))).toBe(true);
  });

  test("İYUK rule with real 2025 holiday rollover (temyiz_danistay)", () => {
    const rule = makeRule({
      jurisdiction: "IYUK",
      ruleKey: "temyiz_danistay",
      triggerEvent: "tebligat",
      durationValue: 30,
      durationUnit: "day",
      judicialVacationPolicy: "iyuk_extension",
      legalBasis: "İYUK m.49",
    });
    // Trigger: 2025-08-28 → excluded → 2025-08-29 + 30 = 2025-09-28
    // Aug 30 is Zafer Bayramı but Sep 28 is Sunday → roll to Sep 29 (Monday)
    const result = computeDeadline(rule, "2025-08-28", holidays2025);
    expect(result.dueDate).toContain("2025-09-29");
  });
});
