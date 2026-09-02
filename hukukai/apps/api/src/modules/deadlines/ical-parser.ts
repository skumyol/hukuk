// SPEC-013 §3.3 — Pure iCal parser for Turkish official holidays
// No I/O, no side effects — takes raw iCal text, returns structured holiday entries.

export type ParsedHoliday = {
  date: string;
  name: string;
  type: "official_holiday" | "judicial_vacation";
  endDate?: string;
};

/**
 * Parse VEVENT blocks from a raw iCal string.
 * Extracts DTSTART (date), SUMMARY (name), and DTEND (for multi-day events).
 * Classifies holiday type from name heuristics.
 */
export function parseICalEvents(rawICal: string): ParsedHoliday[] {
  const events = extractVEvents(rawICal);
  const holidays: ParsedHoliday[] = [];

  for (const event of events) {
    const startDate = extractDateProperty(event, "DTSTART");
    const summary = extractTextProperty(event, "SUMMARY");
    if (!startDate || !summary) continue;

    const endDate = extractDateProperty(event, "DTEND");
    const type = classifyHoliday(summary);

    if (endDate && endDate !== startDate) {
      // Multi-day event — expand to individual dates
      const dates = expandDateRange(startDate, endDate);
      for (const date of dates) {
        holidays.push({ date, name: summary, type });
      }
    } else {
      holidays.push({ date: startDate, name: summary, type, endDate: undefined });
    }
  }

  return holidays;
}

function extractVEvents(rawICal: string): string[] {
  const events: string[] = [];
  const regex = /BEGIN:VEVENT([\s\S]*?)END:VEVENT/g;
  let match: RegExpExecArray | null;
  // biome-ignore lint/suspicious/noAssignInExpressions: standard regex exec loop
  while ((match = regex.exec(rawICal)) !== null) {
    events.push(match[1]);
  }
  return events;
}

function extractDateProperty(event: string, prop: string): string | null {
  // Match DTSTART;VALUE=DATE:20250101 or DTSTART:20250101T000000Z
  const regex = new RegExp(`^${prop}(?:;[^:]*)?:(\\d{8})(?:T\\d{6}Z?)?`, "m");
  const match = event.match(regex);
  if (!match) return null;
  const raw = match[1];
  return `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
}

function extractTextProperty(event: string, prop: string): string | null {
  // Match SUMMARY:Yılbaşı or SUMMARY;LANGUAGE=tr:Yılbaşı
  const regex = new RegExp(`^${prop}(?:;[^:]*)?:(.+)$`, "m");
  const match = event.match(regex);
  if (!match) return null;
  // Unescape iCal text escaping
  return match[1]
    .replace(/\\n/g, " ")
    .replace(/\\,/g, ",")
    .replace(/\\;/g, ";")
    .replace(/\\\\/g, "\\")
    .trim();
}

function classifyHoliday(name: string): "official_holiday" | "judicial_vacation" {
  const lower = name.toLowerCase();
  if (lower.includes("adli tatil") || lower.includes("çalışmaya ara")) {
    return "judicial_vacation";
  }
  return "official_holiday";
}

/**
 * Expand a date range (inclusive start, exclusive end for all-day events)
 * to individual date strings. iCal all-day events have DTEND = day after last day.
 */
function expandDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const start = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);

  const current = new Date(start);
  while (current < end) {
    const y = current.getUTCFullYear();
    const m = String(current.getUTCMonth() + 1).padStart(2, "0");
    const d = String(current.getUTCDate()).padStart(2, "0");
    dates.push(`${y}-${m}-${d}`);
    current.setUTCDate(current.getUTCDate() + 1);
  }

  return dates;
}
