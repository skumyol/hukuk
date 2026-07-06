// SPEC-013 §3.1 — Deadline compute engine
// Pure function: rule + triggerDate + holidays → DeadlineComputeResult
// No DB access, no side effects.

import type { LegalDeadlineRule, DeadlineComputeResult } from "@hukukai/domain";
import {
  addDurationByUnit,
  excludeTriggerDay,
  isNonWorkingDay,
  rollForwardToWorkingDay,
  type HolidayEntry,
  type PureDate,
} from "./date-math";
import { vacationPolicyHandlers } from "./vacation-policies";

export type ComputeAssumptions = {
  courtGrantedExtensionDays?: number;
  judicialVacationApplicableOverride?: boolean;
  specialProcedureCode?: string;
};

export function computeDeadline(
  rule: LegalDeadlineRule,
  triggerDate: string,
  holidays: HolidayEntry[],
  assumptions?: ComputeAssumptions,
): DeadlineComputeResult {
  const steps: string[] = [];
  const warnings: string[] = [];

  const trigger = triggerDate.slice(0, 10) as PureDate;
  steps.push(`Tetikleme tarihi: ${trigger} (${rule.triggerEvent})`);

  // Step 1: Exclude trigger day if rule says so
  let countingStart: PureDate = trigger;
  if (!rule.triggerDayIncluded) {
    countingStart = excludeTriggerDay(trigger);
    steps.push(`Tetikleme günü sayılmaz, sayım ${countingStart} tarihinden başlar.`);
  } else {
    steps.push(`Tetikleme günü sayıma dahil edilir, sayım ${countingStart} tarihinden başlar.`);
  }

  // Step 2: Add duration by unit
  let dueDate = addDurationByUnit(
    countingStart,
    rule.durationValue,
    rule.durationUnit,
    holidays,
  );
  steps.push(
    `Süre eklendi: ${rule.durationValue} ${rule.durationUnit} → ara vade: ${dueDate}`,
  );

  // Step 3: Apply court-granted extension if specified
  if (assumptions?.courtGrantedExtensionDays && assumptions.courtGrantedExtensionDays > 0) {
    const before = dueDate;
    dueDate = addDurationByUnit(dueDate, assumptions.courtGrantedExtensionDays, "day", holidays);
    steps.push(
      `Mahkeme ek süresi: ${assumptions.courtGrantedExtensionDays} gün → ara vade: ${dueDate} (öncesi: ${before})`,
    );
  }

  // Step 4: Apply judicial vacation policy
  const vacationHandler = vacationPolicyHandlers[rule.judicialVacationPolicy];
  if (vacationHandler) {
    // Allow override of vacation applicability
    if (assumptions?.judicialVacationApplicableOverride === false) {
      steps.push(`Adli tatil politikası (${rule.judicialVacationPolicy}) kullanıcı tarafından devre dışı bırakıldı.`);
    } else {
      const vacationResult = vacationHandler(dueDate, trigger, holidays);
      if (vacationResult.applied) {
        dueDate = vacationResult.dueDate;
      }
      steps.push(vacationResult.description);
    }
  }

  // Step 5: Roll forward to working day if last day is weekend/holiday
  if (rule.lastDayHolidayPolicy === "roll_forward") {
    if (isNonWorkingDay(dueDate, holidays)) {
      const before = dueDate;
      dueDate = rollForwardToWorkingDay(dueDate, holidays);
      steps.push(
        `Son gün (${before}) hafta sonu/resmî tatil — ilk iş gününe uzatıldı: ${dueDate}`,
      );
    }
  }

  // Step 6: Warnings
  if (rule.requiresLawyerReview) {
    warnings.push(
      "Bu kural lawyer_draft statüsündedir — avukat onayı gereklidir.",
    );
  }

  // Check if holiday data is available for the trigger year
  const triggerYear = parseInt(trigger.slice(0, 4), 10);
  const hasHolidaysForYear = holidays.some((h) => h.date.startsWith(String(triggerYear)));
  if (!hasHolidaysForYear && holidays.length === 0) {
    warnings.push(
      `${triggerYear} yılı için resmî tatil verisi bulunamadı — hafta sonu kontrolü aktif, tatil kontrolü pasif.`,
    );
  }

  const basis = `${rule.legalBasis} (${rule.jurisdiction} ${rule.ruleKey})`;

  return {
    dueDate: `${dueDate}T23:59:59.000Z`,
    ruleVersionId: rule.id,
    confidenceLevel: rule.confidenceLevel,
    requiresLawyerReview: rule.requiresLawyerReview,
    basis,
    steps,
    warnings,
  };
}
