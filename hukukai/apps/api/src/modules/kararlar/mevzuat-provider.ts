import type { LegislationText } from "@hukukai/domain";
import { sql } from "drizzle-orm";
import { PDFParse } from "pdf-parse";
import { db, schema } from "../../db";

// SPEC-012 / D18 — mevzuat.gov.tr search adapter
// Searches Turkish legislation via mevzuat.gov.tr, caches results in mevzuat_cache,
// and stamps version/freshness. Stale-law guard warns when a cited madde may be superseded.
//
// Env vars:
//   MEVZUAT_PROVIDER=stub|govtr  (default: stub)
//   MEVZUAT_GOVTR_BASE_URL=https://www.mevzuat.gov.tr

const STALE_THRESHOLD_DAYS = 365; // Re-fetch if cache entry is older than 1 year
const DEFAULT_BASE_URL = "https://www.mevzuat.gov.tr";
const FETCH_TIMEOUT_MS = 30_000;

const COMMON_LAW_NUMBERS: Record<string, string> = {
  "türk borçlar kanunu": "6098",
  tbk: "6098",
  "hukuk muhakemeleri kanunu": "6100",
  hmk: "6100",
  "türk ceza kanunu": "5237",
  tck: "5237",
  "ceza muhakemesi kanunu": "5271",
  cmk: "5271",
  "türk medeni kanunu": "4721",
  tmk: "4721",
  "icra ve iflas kanunu": "2004",
  "iik": "2004",
  "i̇i̇k": "2004",
  "idari yargılama usulü kanunu": "2577",
  iyuk: "2577",
  "i̇yuk": "2577",
  "kişisel verilerin korunması kanunu": "6698",
  kvkk: "6698",
  "avukatlık kanunu": "1136",
};

export type MevzuatSearchParams = {
  kanun?: string;
  madde?: string;
  query?: string;
};

export interface MevzuatProvider {
  fetch(params: MevzuatSearchParams): Promise<LegislationText>;
}

// --- Stub provider (dev/test) ---

export class StubMevzuatProvider implements MevzuatProvider {
  async fetch(params: MevzuatSearchParams): Promise<LegislationText> {
    const title = params.kanun ?? "Türk Medeni Kanunu";
    const articleNo = params.madde ?? "1";
    return {
      title,
      articleNo,
      text: `**${title} Madde ${articleNo}**\n\nBu bir stub mevzuat metnidir. Arama: "${params.query ?? ""}"`,
      versionLabel: "stub-v1",
      sourceUrl: "https://www.mevzuat.gov.tr/stub",
      fetchedAt: new Date().toISOString(),
      staleWarning: false,
    };
  }
}

// --- mevzuat.gov.tr provider (real implementation placeholder) ---

export class GovTrMevzuatProvider implements MevzuatProvider {
  constructor(private readonly baseUrl = process.env.MEVZUAT_GOVTR_BASE_URL ?? DEFAULT_BASE_URL) {}

  async fetch(params: MevzuatSearchParams): Promise<LegislationText> {
    const lawNo = resolveLawNumber(params.kanun ?? params.query ?? "");
    if (!lawNo) {
      throw new Error(
        "mevzuat.gov.tr provider requires a numeric kanun value or a known law name abbreviation",
      );
    }

    const sourceUrl = `${this.baseUrl.replace(/\/$/, "")}/MevzuatMetin/1.5.${lawNo}.pdf`;
    const bytes = await fetchBytes(sourceUrl);
    const text = await extractPdfText(bytes);
    const articleText = params.madde ? extractArticle(text, params.madde) : text.slice(0, 20_000);

    return {
      title: params.kanun?.trim() || `Kanun No. ${lawNo}`,
      articleNo: params.madde,
      text: articleText || text.slice(0, 20_000),
      versionLabel: `mevzuat.gov.tr:${lawNo}`,
      sourceUrl,
      fetchedAt: new Date().toISOString(),
      staleWarning: false,
    };
  }
}

function normalizeLawName(value: string): string {
  return value
    .toLocaleLowerCase("tr-TR")
    .replace(/\s+/g, " ")
    .replace(/[()]/g, "")
    .trim();
}

export function resolveLawNumber(value: string): string | undefined {
  const normalized = normalizeLawName(value);
  const numeric = normalized.match(/\b(\d{3,5})\b/);
  if (numeric) return numeric[1];
  return COMMON_LAW_NUMBERS[normalized];
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/pdf,*/*",
        "User-Agent": "HukukAI/0.3 legal-research adapter",
      },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`mevzuat.gov.tr returned HTTP ${response.status}`);
    }
    return new Uint8Array(await response.arrayBuffer());
  } finally {
    clearTimeout(timeout);
  }
}

async function extractPdfText(bytes: Uint8Array): Promise<string> {
  const parser = new PDFParse({ data: Buffer.from(bytes) });
  try {
    const result = await parser.getText();
    return result.text.trim();
  } finally {
    await parser.destroy();
  }
}

export function extractArticle(text: string, articleNo: string): string {
  const escaped = articleNo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const startPattern = new RegExp(
    `(?:^|\\n)\\s*(?:MADDE|Madde)\\s+${escaped}\\s*(?:-|–|—|\\.)?`,
  );
  const start = text.search(startPattern);
  if (start < 0) return "";
  const rest = text.slice(start);
  const next = rest.slice(1).search(/\n\s*(?:MADDE|Madde)\s+\d+[\/A-ZÇĞİÖŞÜ]*/);
  return (next >= 0 ? rest.slice(0, next + 1) : rest).trim().slice(0, 20_000);
}

// --- Freshness guard ---

function isStale(fetchedAt: Date): boolean {
  const ageMs = Date.now() - fetchedAt.getTime();
  return ageMs > STALE_THRESHOLD_DAYS * 24 * 60 * 60 * 1000;
}

// --- Cached search with freshness stamping ---

export async function searchMevzuat(
  params: MevzuatSearchParams,
): Promise<LegislationText> {
  const { kanun, madde, query } = params;

  // Safety assertion: mevzuat_cache is a global table (SPEC-001 §6.12, no RLS).
  // This function must NOT run inside a tenant-scoped transaction on the same connection,
  // as that would be misleading. Verify no tenant context is set.
  const tenantCheck = await db.execute(
    sql`select nullif(current_setting('app.current_tenant', true), '')::text as tenant_id`,
  );
  const currentTenant = (tenantCheck as unknown as Array<{ tenant_id: string | null }>)[0]?.tenant_id;
  if (currentTenant) {
    throw new Error(
      `searchMevzuat must not be called inside a tenant context (found tenant: ${currentTenant}). ` +
        "Use the global db connection outside of withTenantContext.",
    );
  }

  // Try cache first (global table, no RLS)
  if (kanun && madde) {
    const cached = await db
      .select()
      .from(schema.mevzuatCache)
      .where(
        sql`${schema.mevzuatCache.title} ILIKE ${`%${kanun}%`} AND ${schema.mevzuatCache.articleNo} = ${madde}`,
      )
      .limit(1);

    if (cached.length > 0) {
      const row = cached[0];
      const stale = isStale(row.fetchedAt);
      if (!stale) {
        return {
          title: row.title,
          articleNo: row.articleNo ?? undefined,
          text: row.text,
          versionLabel: row.versionLabel ?? undefined,
          sourceUrl: row.sourceUrl ?? undefined,
          fetchedAt: row.fetchedAt.toISOString(),
          staleWarning: false,
        };
      }
      // Stale — re-fetch and update cache
    }
  }

  // Fetch from provider
  const provider = getMevzuatProvider();
  const result = await provider.fetch(params);

  // Write to cache (upsert — update if exists, insert if new)
  if (kanun) {
    await db
      .insert(schema.mevzuatCache)
      .values({
        title: result.title,
        articleNo: result.articleNo ?? null,
        text: result.text,
        versionLabel: result.versionLabel ?? null,
        sourceUrl: result.sourceUrl ?? null,
        fetchedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [schema.mevzuatCache.title, schema.mevzuatCache.articleNo],
        set: {
          text: result.text,
          versionLabel: result.versionLabel ?? null,
          sourceUrl: result.sourceUrl ?? null,
          fetchedAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .execute();
  }

  return result;
}

// --- Singleton ---

let provider: MevzuatProvider | null = null;

export function getMevzuatProvider(): MevzuatProvider {
  if (provider) return provider;

  const kind = process.env.MEVZUAT_PROVIDER ?? "stub";
  switch (kind) {
    case "govtr":
      provider = new GovTrMevzuatProvider();
      break;
    case "stub":
    default:
      provider = new StubMevzuatProvider();
  }

  return provider;
}

export function setMevzuatProvider(p: MevzuatProvider): void {
  provider = p;
}
