import { db } from "./index";
import { legalDeadlineRule } from "./schema/deadlines";

// SPEC-013 §3.5 — Seed lawyer-draft deadline rules
// All rules: requires_lawyer_review=true, confidence_level='lawyer_draft', status='draft'
// Source: docs/product/avukat-gorusme-sure-hesaplama.md §2.1

type SeedRule = {
  ruleKey: string;
  jurisdiction: "HMK" | "CMK" | "IYUK" | "IIK";
  procedureType?: string;
  triggerEvent:
    | "tebligat"
    | "tefhim"
    | "gerekceli_karar_tebligi"
    | "ilan"
    | "ogrenme"
    | "mahkeme_karari";
  durationValue: number;
  durationUnit: "day" | "week" | "month" | "year" | "working_day";
  judicialVacationPolicy:
    | "hmk_extension"
    | "iyuk_extension"
    | "cmk_extension"
    | "does_not_apply"
    | "icra_special";
  legalBasis: string;
  effectiveFrom: string;
  effectiveTo?: string;
  sourceRef: string;
};

const seedRules: SeedRule[] = [
  {
    ruleKey: "cevap_dilekcesi",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.127",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "cevaba_cevap",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.136",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "istinaf_hukuk",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.345",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "temyiz_hukuk",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.361",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "bilirkisi_itiraz",
    jurisdiction: "HMK",
    triggerEvent: "tebligat",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "hmk_extension",
    legalBasis: "HMK m.281",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "istinaf_cmk_v1",
    jurisdiction: "CMK",
    triggerEvent: "tefhim",
    durationValue: 7,
    durationUnit: "day",
    judicialVacationPolicy: "cmk_extension",
    legalBasis: "CMK m.273",
    effectiveFrom: "2020-01-01",
    effectiveTo: "2024-05-31",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "istinaf_cmk_v2",
    jurisdiction: "CMK",
    triggerEvent: "gerekceli_karar_tebligi",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "cmk_extension",
    legalBasis: "CMK m.273",
    effectiveFrom: "2024-06-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "temyiz_cmk_v1",
    jurisdiction: "CMK",
    triggerEvent: "tebligat",
    durationValue: 15,
    durationUnit: "day",
    judicialVacationPolicy: "cmk_extension",
    legalBasis: "CMK m.291",
    effectiveFrom: "2020-01-01",
    effectiveTo: "2024-05-31",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "temyiz_cmk_v2",
    jurisdiction: "CMK",
    triggerEvent: "gerekceli_karar_tebligi",
    durationValue: 2,
    durationUnit: "week",
    judicialVacationPolicy: "cmk_extension",
    legalBasis: "CMK m.291",
    effectiveFrom: "2024-06-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "iptal_davasi_idare",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 60,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.7",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "iptal_davasi_vergi",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.7",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "istinaf_iyuk",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.45",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "odeme_emrine_itiraz",
    jurisdiction: "IIK",
    triggerEvent: "tebligat",
    durationValue: 7,
    durationUnit: "day",
    judicialVacationPolicy: "icra_special",
    legalBasis: "İİK m.62",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "itirazin_iptali",
    jurisdiction: "IIK",
    triggerEvent: "tebligat",
    durationValue: 1,
    durationUnit: "year",
    judicialVacationPolicy: "icra_special",
    legalBasis: "İİK m.67",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  {
    ruleKey: "istihkak_iddia",
    jurisdiction: "IIK",
    triggerEvent: "ogrenme",
    durationValue: 7,
    durationUnit: "day",
    judicialVacationPolicy: "icra_special",
    legalBasis: "İİK m.96",
    effectiveFrom: "2020-01-01",
    sourceRef: "docs/product/avukat-gorusme-sure-hesaplama.md §2.1",
  },
  // L8 — Additional İYUK administrative justice rules for fixture coverage
  {
    ruleKey: "yurutmenin_durdurulmasi",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 7,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.27/28",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.27-28 — yürütmenin durdurulması talebi",
  },
  {
    ruleKey: "iptal_davasi_danistay",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 60,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.24",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.24 — Danıştay'da iptal davası",
  },
  {
    ruleKey: "temyiz_danistay",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.49",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.49 — Danıştay temyiz",
  },
  {
    ruleKey: "istinaf_danistay_bolge",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.45",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.45 — Danıştay bölge idare mahkemesi istinaf",
  },
  {
    ruleKey: "itiraz_idare_mahkemesi",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 7,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.17",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.17 — idare mahkemesi itiraz",
  },
  {
    ruleKey: "acil_yargilama",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "İYUK m.27/3",
    effectiveFrom: "2020-01-01",
    sourceRef: "İYUK m.27/3 — acil yargılama",
  },
  {
    ruleKey: "vergi_itiraz",
    jurisdiction: "IYUK",
    triggerEvent: "tebligat",
    durationValue: 30,
    durationUnit: "day",
    judicialVacationPolicy: "iyuk_extension",
    legalBasis: "VUK m.376",
    effectiveFrom: "2020-01-01",
    sourceRef: "VUK m.376 — vergi tarhına itiraz",
  },
];

export async function seedDeadlineRules(): Promise<void> {
  for (const rule of seedRules) {
    await db
      .insert(legalDeadlineRule)
      .values({
        ruleKey: rule.ruleKey,
        jurisdiction: rule.jurisdiction,
        procedureType: rule.procedureType ?? null,
        triggerEvent: rule.triggerEvent,
        durationValue: rule.durationValue,
        durationUnit: rule.durationUnit,
        countingMethod: "calendar",
        triggerDayIncluded: false,
        lastDayHolidayPolicy: "roll_forward",
        judicialVacationPolicy: rule.judicialVacationPolicy,
        legalBasis: rule.legalBasis,
        effectiveFrom: rule.effectiveFrom,
        effectiveTo: rule.effectiveTo ?? null,
        exceptions: {},
        status: "draft",
        requiresLawyerReview: true,
        confidenceLevel: "lawyer_draft",
        sourceRef: rule.sourceRef,
      })
      .onConflictDoNothing({
        target: [
          legalDeadlineRule.jurisdiction,
          legalDeadlineRule.ruleKey,
          legalDeadlineRule.triggerEvent,
          legalDeadlineRule.effectiveFrom,
        ],
      });
  }
}

if (import.meta.main) {
  await seedDeadlineRules();
  console.log(`Seeded ${seedRules.length} lawyer-draft deadline rules`);
  process.exit(0);
}
