// SPEC-013 §3.4 — Pure date math utilities
// No DB access, no side effects. All functions operate on ISO date strings (YYYY-MM-DD).

export type PureDate = string; // YYYY-MM-DD format

export function parseDate(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}

export function formatDate(d: Date): PureDate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: PureDate, n: number): PureDate {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + n);
  return formatDate(d);
}

export function addWeeks(date: PureDate, n: number): PureDate {
  return addDays(date, n * 7);
}

export function addMonths(date: PureDate, n: number): PureDate {
  const d = parseDate(date);
  d.setUTCMonth(d.getUTCMonth() + n);
  return formatDate(d);
}

export function addYears(date: PureDate, n: number): PureDate {
  const d = parseDate(date);
  d.setUTCFullYear(d.getUTCFullYear() + n);
  return formatDate(d);
}

export function isWeekend(date: PureDate): boolean {
  const d = parseDate(date);
  const day = d.getUTCDay();
  return day === 0 || day === 6; // Sunday or Saturday
}

export type HolidayEntry = {
  date: string;
  name: string;
  type: string;
};

export function isOfficialHoliday(date: PureDate, holidays: HolidayEntry[]): HolidayEntry | null {
  return holidays.find((h) => h.date === date) ?? null;
}

export function isNonWorkingDay(date: PureDate, holidays: HolidayEntry[]): boolean {
  return isWeekend(date) || isOfficialHoliday(date, holidays) !== null;
}

export function rollForwardToWorkingDay(date: PureDate, holidays: HolidayEntry[]): PureDate {
  let current = date;
  while (isNonWorkingDay(current, holidays)) {
    current = addDays(current, 1);
  }
  return current;
}

export function excludeTriggerDay(date: PureDate): PureDate {
  return addDays(date, 1);
}

export function addDurationByUnit(
  date: PureDate,
  value: number,
  unit: "day" | "week" | "month" | "year" | "working_day",
  holidays: HolidayEntry[],
): PureDate {
  switch (unit) {
    case "day":
      return addDays(date, value);
    case "week":
      return addWeeks(date, value);
    case "month":
      return addMonths(date, value);
    case "year":
      return addYears(date, value);
    case "working_day": {
      let current = date;
      let count = 0;
      while (count < value) {
        current = addDays(current, 1);
        if (!isNonWorkingDay(current, holidays)) {
          count++;
        }
      }
      return current;
    }
  }
}

export function getYear(date: PureDate): number {
  return parseDate(date).getUTCFullYear();
}
