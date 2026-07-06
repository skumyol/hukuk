// SPEC-013 §3.3 — Holiday sync worker
// Fetches Turkish official holidays from Google Calendar iCal feed and upserts into DB.

import { db, schema } from "../../db";
import { legalHolidayCalendar } from "../../db/schema/deadlines";
import { parseICalEvents, type ParsedHoliday } from "./ical-parser";

const DEFAULT_ICAL_URL =
  "https://calendar.google.com/calendar/ical/tr.turkish%23holiday%40group.v.calendar.google.com/public/basic.ics";

export type SyncResult = {
  fetched: number;
  inserted: number;
  skipped: number;
};

/**
 * Fetch iCal feed, parse holidays, and upsert into legal_holiday_calendar.
 * Idempotent — re-running only inserts new dates (unique constraint on date).
 */
export async function syncHolidays(): Promise<SyncResult> {
  const feedUrl = process.env.HOLIDAY_ICAL_URL ?? DEFAULT_ICAL_URL;

  const response = await fetch(feedUrl, {
    headers: { Accept: "text/calendar" },
  });

  if (!response.ok) {
    throw new Error(`Holiday iCal fetch failed: ${response.status} ${response.statusText}`);
  }

  const rawICal = await response.text();
  const parsed = parseICalEvents(rawICal);

  let inserted = 0;
  let skipped = 0;

  for (const holiday of parsed) {
    const year = parseInt(holiday.date.slice(0, 4), 10);
    const result = await db
      .insert(legalHolidayCalendar)
      .values({
        date: holiday.date,
        name: holiday.name,
        type: holiday.type,
        year,
        sourceRef: "Google Calendar (tr.turkish#holiday)",
      })
      .onConflictDoNothing({
        target: [legalHolidayCalendar.date],
      })
      .returning({ id: legalHolidayCalendar.id });

    if (result.length > 0) {
      inserted++;
    } else {
      skipped++;
    }
  }

  console.log(
    `[holiday-sync] fetched=${parsed.length} inserted=${inserted} skipped=${skipped}`,
  );

  return { fetched: parsed.length, inserted, skipped };
}

/**
 * Pure helper for testing: convert ParsedHoliday to DB row shape.
 */
export function toHolidayRow(holiday: ParsedHoliday) {
  return {
    date: holiday.date,
    name: holiday.name,
    type: holiday.type as "official_holiday" | "judicial_vacation",
    year: parseInt(holiday.date.slice(0, 4), 10),
    sourceRef: "Google Calendar (tr.turkish#holiday)",
  };
}
