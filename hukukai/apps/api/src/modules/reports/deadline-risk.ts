import type { DeadlineRiskBand, DeadlineRiskReportResponse } from "@hukukai/contracts";
import { sql } from "drizzle-orm";
import { type Tx, withTenantContext } from "../../db";

type ActorContext = {
  tenantId: string;
};

type DeadlineRiskRow = {
  id: string;
  label: string;
  matter_id: string;
  matter_title: string;
  due_at: Date;
  source: string;
  confirmation: "confirmed" | "needs_review";
  completed_at: Date | null;
};

function classifyBand(dueAt: Date, now: Date, completed: boolean): DeadlineRiskBand {
  if (completed) return "normal";
  const diffMs = dueAt.getTime() - now.getTime();
  if (diffMs < 0) return "overdue";
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dueDay = startOfDay(dueAt).getTime();
  const nowDay = startOfDay(now).getTime();
  const dayMs = 86400000;
  const dayDiff = Math.round((dueDay - nowDay) / dayMs);
  if (dayDiff === 0) return "today";
  if (dayDiff === 1) return "t1";
  if (dayDiff <= 3) return "t3";
  if (dayDiff <= 7) return "t7";
  return "normal";
}

export type DeadlineRiskRows = {
  generatedAt: Date;
  rows: DeadlineRiskRow[];
};

export function composeDeadlineRiskReport(
  rows: DeadlineRiskRows,
  now: Date = new Date(),
): DeadlineRiskReportResponse {
  const summary: Record<DeadlineRiskBand, number> = {
    overdue: 0,
    today: 0,
    t1: 0,
    t3: 0,
    t7: 0,
    normal: 0,
  };

  const items = rows.rows.map((row) => {
    const completed = row.completed_at !== null;
    const band = classifyBand(row.due_at, now, completed);
    summary[band]++;

    return {
      id: row.id,
      label: row.label,
      matterId: row.matter_id,
      matterTitle: row.matter_title,
      dueAt: row.due_at.toISOString(),
      band,
      source: row.source,
      confirmation: row.confirmation,
      completed,
    };
  });

  items.sort((a, b) => {
    const bandOrder: DeadlineRiskBand[] = ["overdue", "today", "t1", "t3", "t7", "normal"];
    const aIdx = bandOrder.indexOf(a.band);
    const bIdx = bandOrder.indexOf(b.band);
    if (aIdx !== bIdx) return aIdx - bIdx;
    return a.dueAt.localeCompare(b.dueAt);
  });

  return {
    generatedAt: rows.generatedAt.toISOString(),
    summary,
    items,
  };
}

async function buildDeadlineRiskReport(tx: Tx): Promise<DeadlineRiskReportResponse> {
  const rows = await tx.execute<DeadlineRiskRow>(sql`
    select
      d.id,
      d.label,
      d.matter_id,
      m.title as matter_title,
      d.due_at,
      d.source,
      d.confirmation,
      d.completed_at
    from deadline d
    join matter m on m.id = d.matter_id
    where d.deleted_at is null
      and m.deleted_at is null
    order by d.due_at asc
    limit 200
  `);

  return composeDeadlineRiskReport({ generatedAt: new Date(), rows });
}

export async function getDeadlineRiskReport(
  actor: ActorContext,
): Promise<DeadlineRiskReportResponse> {
  return withTenantContext(actor.tenantId, buildDeadlineRiskReport);
}
