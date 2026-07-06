import type { LegislationText } from "@hukukai/domain";
import { sql } from "drizzle-orm";
import { db, schema } from "../../db";

// SPEC-012 / D18 — mevzuat.gov.tr search adapter
// Searches Turkish legislation via mevzuat.gov.tr, caches results in mevzuat_cache,
// and stamps version/freshness. Stale-law guard warns when a cited madde may be superseded.
//
// Env vars:
//   MEVZUAT_PROVIDER=stub|govtr  (default: stub)

const STALE_THRESHOLD_DAYS = 365; // Re-fetch if cache entry is older than 1 year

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

class GovTrMevzuatProvider implements MevzuatProvider {
  async fetch(params: MevzuatSearchParams): Promise<LegislationText> {
    // TODO: Implement real mevzuat.gov.tr API call
    // For now, fall back to stub
    const stub = new StubMevzuatProvider();
    return stub.fetch(params);
  }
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
