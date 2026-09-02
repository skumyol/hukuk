import { db } from "./index";
import { legalHolidayCalendar } from "./schema/deadlines";

// SPEC-013 §3.3 — Seed Turkish official holidays and judicial vacation periods
// Source: Resmî Gazete / T.C. Cumhurbaşkanlığı genelgeleri
// All dates are lawyer-draft and require official-source validation before production use.

type SeedHoliday = {
  date: string;
  name: string;
  type: "official_holiday" | "judicial_vacation" | "icra_special";
  year: number;
  sourceRef: string;
};

const seedHolidays: SeedHoliday[] = [
  // --- 2025 ---

  // Fixed official holidays
  {
    date: "2025-01-01",
    name: "Yılbaşı",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-04-23",
    name: "Ulusal Egemenlik ve Çocuk Bayramı",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-05-01",
    name: "Emek ve Dayanışma Günü",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-05-19",
    name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-07-15",
    name: "Demokrasi ve Millî Birlik Günü",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-08-30",
    name: "Zafer Bayramı",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2025-10-29",
    name: "Cumhuriyet Bayramı",
    type: "official_holiday",
    year: 2025,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },

  // Religious holidays 2025 (Diyanet takvim)
  {
    date: "2025-03-30",
    name: "Ramazan Bayramı (Arefe - yarım gün)",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-03-31",
    name: "Ramazan Bayramı 1. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-04-01",
    name: "Ramazan Bayramı 2. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-04-02",
    name: "Ramazan Bayramı 3. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-06-05",
    name: "Kurban Bayramı (Arefe - yarım gün)",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-06-06",
    name: "Kurban Bayramı 1. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-06-07",
    name: "Kurban Bayramı 2. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-06-08",
    name: "Kurban Bayramı 3. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2025-06-09",
    name: "Kurban Bayramı 4. Gün",
    type: "official_holiday",
    year: 2025,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },

  // Judicial vacation 2025 (adli tatil) — July 20 to August 31
  {
    date: "2025-07-20",
    name: "Adli Tatil Başlangıcı",
    type: "judicial_vacation",
    year: 2025,
    sourceRef: "HMK m.182",
  },
  {
    date: "2025-08-31",
    name: "Adli Tatil Bitişi",
    type: "judicial_vacation",
    year: 2025,
    sourceRef: "HMK m.182",
  },

  // --- 2026 ---

  // Fixed official holidays
  {
    date: "2026-01-01",
    name: "Yılbaşı",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-04-23",
    name: "Ulusal Egemenlik ve Çocuk Bayramı",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-05-01",
    name: "Emek ve Dayanışma Günü",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-05-19",
    name: "Atatürk'ü Anma, Gençlik ve Spor Bayramı",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-07-15",
    name: "Demokrasi ve Millî Birlik Günü",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-08-30",
    name: "Zafer Bayramı",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },
  {
    date: "2026-10-29",
    name: "Cumhuriyet Bayramı",
    type: "official_holiday",
    year: 2026,
    sourceRef: "T.C. Cumhurbaşkanlığı genelgesi",
  },

  // Religious holidays 2026 (Diyanet takvim — approximate, subject to moon sighting)
  {
    date: "2026-03-20",
    name: "Ramazan Bayramı (Arefe - yarım gün)",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-03-21",
    name: "Ramazan Bayramı 1. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-03-22",
    name: "Ramazan Bayramı 2. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-03-23",
    name: "Ramazan Bayramı 3. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-05-25",
    name: "Kurban Bayramı (Arefe - yarım gün)",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-05-26",
    name: "Kurban Bayramı 1. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-05-27",
    name: "Kurban Bayramı 2. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-05-28",
    name: "Kurban Bayramı 3. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },
  {
    date: "2026-05-29",
    name: "Kurban Bayramı 4. Gün",
    type: "official_holiday",
    year: 2026,
    sourceRef: "Diyanet İşleri Başkanlığı",
  },

  // Judicial vacation 2026 (adli tatil) — July 20 to August 31
  {
    date: "2026-07-20",
    name: "Adli Tatil Başlangıcı",
    type: "judicial_vacation",
    year: 2026,
    sourceRef: "HMK m.182",
  },
  {
    date: "2026-08-31",
    name: "Adli Tatil Bitişi",
    type: "judicial_vacation",
    year: 2026,
    sourceRef: "HMK m.182",
  },
];

export async function runHolidaySeed(): Promise<void> {
  for (const holiday of seedHolidays) {
    await db
      .insert(legalHolidayCalendar)
      .values({
        date: holiday.date,
        name: holiday.name,
        type: holiday.type,
        year: holiday.year,
        sourceRef: holiday.sourceRef,
      })
      .onConflictDoNothing({
        target: [legalHolidayCalendar.date],
      });
  }
}

if (import.meta.main) {
  await runHolidaySeed();
  console.log(`Seeded ${seedHolidays.length} holiday entries for 2025-2026`);
  process.exit(0);
}
