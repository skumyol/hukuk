import { describe, expect, test } from "bun:test";
import { parseICalEvents } from "./ical-parser";

const sampleICal = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Google Inc//Google Calendar 1.0//EN
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250101
DTEND;VALUE=DATE:20250102
SUMMARY:Yılbaşı
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250331
DTEND;VALUE=DATE:20250403
SUMMARY:Ramazan Bayramı (1. Gün)
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250423
DTEND;VALUE=DATE:20250424
SUMMARY:Ulusal Egemenlik ve Çocuk Bayramı
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250605
DTEND;VALUE=DATE:20250610
SUMMARY:Kurban Bayramı (1. Gün)
END:VEVENT
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250720
DTEND;VALUE=DATE:20250901
SUMMARY:Adli Tatil
END:VEVENT
BEGIN:VEVENT
DTSTART:20251029T000000Z
DTEND:20251030T000000Z
SUMMARY:Cumhuriyet Bayramı
END:VEVENT
END:VCALENDAR`;

describe("iCal parser", () => {
  test("parses single-day holiday", () => {
    const holidays = parseICalEvents(sampleICal);
    const yeniYil = holidays.find((h) => h.name === "Yılbaşı");
    expect(yeniYil).toBeDefined();
    expect(yeniYil?.date).toBe("2025-01-01");
    expect(yeniYil?.type).toBe("official_holiday");
  });

  test("expands multi-day holiday to individual dates", () => {
    const holidays = parseICalEvents(sampleICal);
    const ramazan = holidays.filter((h) => h.name.includes("Ramazan"));
    // DTEND is exclusive in iCal: 20250331 to 20250403 = 3 days (Mar 31, Apr 1, Apr 2)
    expect(ramazan).toHaveLength(3);
    expect(ramazan.map((h) => h.date)).toEqual(["2025-03-31", "2025-04-01", "2025-04-02"]);
  });

  test("expands Kurban Bayramı to 5 days", () => {
    const holidays = parseICalEvents(sampleICal);
    const kurban = holidays.filter((h) => h.name.includes("Kurban"));
    // 20250605 to 20250610 = 5 days
    expect(kurban).toHaveLength(5);
    expect(kurban[0].date).toBe("2025-06-05");
    expect(kurban[4].date).toBe("2025-06-09");
  });

  test("classifies adli tatil as judicial_vacation", () => {
    const holidays = parseICalEvents(sampleICal);
    const tatil = holidays.find((h) => h.name === "Adli Tatil");
    expect(tatil).toBeDefined();
    expect(tatil?.type).toBe("judicial_vacation");
  });

  test("classifies regular holidays as official_holiday", () => {
    const holidays = parseICalEvents(sampleICal);
    const cumhuriyet = holidays.find((h) => h.name === "Cumhuriyet Bayramı");
    expect(cumhuriyet).toBeDefined();
    expect(cumhuriyet?.type).toBe("official_holiday");
  });

  test("handles timed events (DTSTART with T suffix)", () => {
    const holidays = parseICalEvents(sampleICal);
    const cumhuriyet = holidays.find((h) => h.name === "Cumhuriyet Bayramı");
    expect(cumhuriyet?.date).toBe("2025-10-29");
  });

  test("expands adli tatil to all vacation days", () => {
    const holidays = parseICalEvents(sampleICal);
    const tatil = holidays.filter((h) => h.name === "Adli Tatil");
    // Jul 20 to Aug 31 (DTEND exclusive Sep 1) = 43 days
    expect(tatil).toHaveLength(43);
    expect(tatil[0].date).toBe("2025-07-20");
    expect(tatil[42].date).toBe("2025-08-31");
  });

  test("returns empty array for empty input", () => {
    expect(parseICalEvents("")).toEqual([]);
  });

  test("returns empty array for input with no VEVENTs", () => {
    expect(parseICalEvents("BEGIN:VCALENDAR\nEND:VCALENDAR")).toEqual([]);
  });

  test("handles iCal text escaping in SUMMARY", () => {
    const escapedICal = `BEGIN:VCALENDAR
BEGIN:VEVENT
DTSTART;VALUE=DATE:20250101
DTEND;VALUE=DATE:20250102
SUMMARY:Test\\, with comma
END:VEVENT
END:VCALENDAR`;
    const holidays = parseICalEvents(escapedICal);
    expect(holidays[0].name).toBe("Test, with comma");
  });
});
