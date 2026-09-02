import type { ClientPortfolioReportResponse } from "@hukukai/contracts";
import { sql } from "drizzle-orm";
import { type Tx, withTenantContext } from "../../db";

type ActorContext = {
  tenantId: string;
};

type ClientPortfolioRow = {
  client_id: string;
  display_name: string;
  kind: string;
  total_matters: number | string;
  open_matters: number | string;
  waiting_matters: number | string;
  closed_matters: number | string;
  total_fee_kurus: number | string | null;
  last_matter_title: string | null;
  last_matter_updated_at: Date | string | null;
};

function num(v: number | string | null | undefined): number {
  return Number(v ?? 0);
}

function isoOrNull(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : v;
}

export type ClientPortfolioRows = {
  generatedAt: Date;
  rows: ClientPortfolioRow[];
};

export function composeClientPortfolioReport(
  rows: ClientPortfolioRows,
): ClientPortfolioReportResponse {
  const items = rows.rows.map((row) => ({
    clientId: row.client_id,
    displayName: row.display_name,
    kind: row.kind,
    totalMatters: num(row.total_matters),
    openMatters: num(row.open_matters),
    waitingMatters: num(row.waiting_matters),
    closedMatters: num(row.closed_matters),
    totalDeadlineKurus: num(row.total_fee_kurus),
    lastMatterTitle: row.last_matter_title,
    lastMatterUpdatedAt: isoOrNull(row.last_matter_updated_at),
  }));

  items.sort((a, b) => b.totalMatters - a.totalMatters);

  const totals = items.reduce(
    (acc, item) => ({
      totalClients: acc.totalClients + 1,
      totalMatters: acc.totalMatters + item.totalMatters,
      openMatters: acc.openMatters + item.openMatters,
    }),
    { totalClients: 0, totalMatters: 0, openMatters: 0 },
  );

  return {
    generatedAt: rows.generatedAt.toISOString(),
    items,
    totals,
  };
}

async function buildClientPortfolioReport(tx: Tx): Promise<ClientPortfolioReportResponse> {
  const rows = await tx.execute<ClientPortfolioRow>(sql`
    with matter_stats as (
      select
        client_id,
        count(*)::int as total_matters,
        count(*) filter (where status = 'open')::int as open_matters,
        count(*) filter (where status = 'waiting')::int as waiting_matters,
        count(*) filter (where status = 'closed')::int as closed_matters,
        (array_agg(title order by updated_at desc))[1] as last_matter_title,
        max(updated_at) as last_matter_updated_at
      from matter
      where deleted_at is null
      group by client_id
    ),
    fee_stats as (
      select m.client_id, coalesce(sum(le.amount_kurus), 0)::bigint as total_fee_kurus
      from ledger_entry le
      join matter m on m.id = le.matter_id
      where le.entry_type = 'fee' and le.currency = 'TRY' and m.deleted_at is null
      group by m.client_id
    )
    select
      c.id as client_id,
      c.display_name,
      c.kind,
      coalesce(ms.total_matters, 0) as total_matters,
      coalesce(ms.open_matters, 0) as open_matters,
      coalesce(ms.waiting_matters, 0) as waiting_matters,
      coalesce(ms.closed_matters, 0) as closed_matters,
      coalesce(fs.total_fee_kurus, 0) as total_fee_kurus,
      ms.last_matter_title,
      ms.last_matter_updated_at
    from client c
    left join matter_stats ms on ms.client_id = c.id
    left join fee_stats fs on fs.client_id = c.id
    where c.deleted_at is null
    order by coalesce(ms.total_matters, 0) desc, c.display_name asc
    limit 200
  `);

  return composeClientPortfolioReport({ generatedAt: new Date(), rows });
}

export async function getClientPortfolioReport(
  actor: ActorContext,
): Promise<ClientPortfolioReportResponse> {
  return withTenantContext(actor.tenantId, buildClientPortfolioReport);
}
