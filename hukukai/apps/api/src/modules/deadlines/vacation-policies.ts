// SPEC-013 §3.4 — Per-jurisdiction judicial vacation policy handlers
// Pure functions, no DB access.

import {
  addDays,
  addWeeks,
  type HolidayEntry,
  type PureDate,
  isWeekend,
  isOfficialHoliday,
  parseDate,
  formatDate,
  getYear,
} from "./date-math";

export type VacationResult = {
  dueDate: PureDate;
  applied: boolean;
  description: string;
};

// HMK adli tatil: July 20 – August 31
// If the deadline falls within the judicial vacation period, it is extended
// to 1 week after the vacation ends (HMK m.104).
export function hmkExtension(
  dueDate: PureDate,
  triggerDate: PureDate,
  _holidays: HolidayEntry[],
): VacationResult {
  const year = getYear(dueDate);
  const vacationStart = `${year}-07-20`;
  const vacationEnd = `${year}-08-31`;

  if (dueDate >= vacationStart && dueDate <= vacationEnd) {
    const extended = addWeeks(vacationEnd, 1);
    return {
      dueDate: extended,
      applied: true,
      description: `HMK adli tatil (20 Temmuz–31 Ağustos ${year}) içinde biten süre, tatil bitiminden itibaren 1 hafta uzatıldı (HMK m.104). Yeni vade: ${extended}`,
    };
  }

  return {
    dueDate,
    applied: false,
    description: "HMK adli tatil uygulanmadı — süre adli tatil dışında bitiyor.",
  };
}

// İYUK çalışmaya ara verme: July 20 – August 31 (same dates, different extension)
// If the deadline falls within the judicial vacation period, it is extended
// by 7 days after the vacation ends.
export function iyukExtension(
  dueDate: PureDate,
  triggerDate: PureDate,
  _holidays: HolidayEntry[],
): VacationResult {
  const year = getYear(dueDate);
  const vacationStart = `${year}-07-20`;
  const vacationEnd = `${year}-08-31`;

  if (dueDate >= vacationStart && dueDate <= vacationEnd) {
    const extended = addDays(vacationEnd, 7);
    return {
      dueDate: extended,
      applied: true,
      description: `İYUK çalışmaya ara verme (${year}) içinde biten süre, ara verme bitiminden itibaren 7 gün uzatıldı. Yeni vade: ${extended}`,
    };
  }

  return {
    dueDate,
    applied: false,
    description: "İYUK çalışmaya ara verme uygulanmadı — süre bu dönem dışında bitiyor.",
  };
}

// CMK adli tatil: generally +3 days extension
export function cmkExtension(
  dueDate: PureDate,
  triggerDate: PureDate,
  _holidays: HolidayEntry[],
): VacationResult {
  const year = getYear(dueDate);
  const vacationStart = `${year}-07-20`;
  const vacationEnd = `${year}-08-31`;

  if (dueDate >= vacationStart && dueDate <= vacationEnd) {
    const extended = addDays(vacationEnd, 3);
    return {
      dueDate: extended,
      applied: true,
      description: `CMK adli tatil (${year}) içinde biten süre, tatil bitiminden itibaren 3 gün uzatıldı. Yeni vade: ${extended}`,
    };
  }

  return {
    dueDate,
    applied: false,
    description: "CMK adli tatil uygulanmadı — süre adli tatil dışında bitiyor.",
  };
}

// İİK — HMK adli tatil otomatik uygulanmaz
export function icraSpecial(
  dueDate: PureDate,
  triggerDate: PureDate,
  _holidays: HolidayEntry[],
): VacationResult {
  return {
    dueDate,
    applied: false,
    description: "İİK icra takiplerinde HMK adli tatil otomatik uygulanmaz.",
  };
}

// No vacation policy applies
export function doesNotApply(
  dueDate: PureDate,
  triggerDate: PureDate,
  _holidays: HolidayEntry[],
): VacationResult {
  return {
    dueDate,
    applied: false,
    description: "Adli tatil politikası uygulanmaz.",
  };
}

export type VacationPolicyHandler = (
  dueDate: PureDate,
  triggerDate: PureDate,
  holidays: HolidayEntry[],
) => VacationResult;

export const vacationPolicyHandlers: Record<string, VacationPolicyHandler> = {
  hmk_extension: hmkExtension,
  iyuk_extension: iyukExtension,
  cmk_extension: cmkExtension,
  icra_special: icraSpecial,
  does_not_apply: doesNotApply,
};
