import type { StaffWorkloadReportResponse } from "@hukukai/contracts";
import { sql } from "drizzle-orm";
import { type Tx, withTenantContext } from "../../db";

type ActorContext = {
  tenantId: string;
};

type StaffWorkloadRow = {
  user_id: string;
  display_name: string;
  role: string;
  open_matters: number | string;
  pending_tasks: number | string;
  upcoming_hearings: number | string;
  at_risk_deadlines: number | string;
};

function num(v: number | string | null | undefined): number {
  return Number(v ?? 0);
}

export type StaffWorkloadRows = {
  generatedAt: Date;
  rows: StaffWorkloadRow[];
};

export function composeStaffWorkloadReport(rows: StaffWorkloadRows): StaffWorkloadReportResponse {
  const items = rows.rows.map((row) => ({
    userId: row.user_id,
    displayName: row.display_name,
    role: row.role,
    openMatters: num(row.open_matters),
    pendingTasks: num(row.pending_tasks),
    upcomingHearings: num(row.upcoming_hearings),
    atRiskDeadlines: num(row.at_risk_deadlines),
  }));

  items.sort((a, b) => b.openMatters + b.pendingTasks - (a.openMatters + a.pendingTasks));

  const totals = items.reduce(
    (acc, item) => ({
      openMatters: acc.openMatters + item.openMatters,
      pendingTasks: acc.pendingTasks + item.pendingTasks,
      upcomingHearings: acc.upcomingHearings + item.upcomingHearings,
      atRiskDeadlines: acc.atRiskDeadlines + item.atRiskDeadlines,
    }),
    { openMatters: 0, pendingTasks: 0, upcomingHearings: 0, atRiskDeadlines: 0 },
  );

  return {
    generatedAt: rows.generatedAt.toISOString(),
    items,
    totals,
  };
}

async function buildStaffWorkloadReport(tx: Tx): Promise<StaffWorkloadReportResponse> {
  const rows = await tx.execute<StaffWorkloadRow>(sql`
    with user_base as (
      select u.id as user_id, u.display_name, u.role
      from app_user u
      where u.is_active = true
    ),
    matter_counts as (
      select owner_user_id as user_id, count(*)::int as open_matters
      from matter
      where deleted_at is null and status in ('open', 'waiting') and owner_user_id is not null
      group by owner_user_id
    ),
    task_counts as (
      select assignee_user_id as user_id, count(*)::int as pending_tasks
      from task
      where deleted_at is null and status in ('todo', 'in_progress') and assignee_user_id is not null
      group by assignee_user_id
    ),
    hearing_counts as (
      select m.owner_user_id as user_id, count(*)::int as upcoming_hearings
      from hearing h
      join matter m on m.id = h.matter_id
      where h.deleted_at is null
        and m.deleted_at is null
        and h.scheduled_at >= now()
        and m.owner_user_id is not null
      group by m.owner_user_id
    ),
    deadline_counts as (
      select m.owner_user_id as user_id, count(*)::int as at_risk_deadlines
      from deadline d
      join matter m on m.id = d.matter_id
      where d.deleted_at is null
        and m.deleted_at is null
        and d.completed_at is null
        and d.due_at < now() + interval '3 days'
        and m.owner_user_id is not null
      group by m.owner_user_id
    )
    select
      ub.user_id,
      ub.display_name,
      ub.role,
      coalesce(mc.open_matters, 0) as open_matters,
      coalesce(tc.pending_tasks, 0) as pending_tasks,
      coalesce(hc.upcoming_hearings, 0) as upcoming_hearings,
      coalesce(dc.at_risk_deadlines, 0) as at_risk_deadlines
    from user_base ub
    left join matter_counts mc on mc.user_id = ub.user_id
    left join task_counts tc on tc.user_id = ub.user_id
    left join hearing_counts hc on hc.user_id = ub.user_id
    left join deadline_counts dc on dc.user_id = ub.user_id
    order by ub.display_name
  `);

  return composeStaffWorkloadReport({ generatedAt: new Date(), rows });
}

export async function getStaffWorkloadReport(
  actor: ActorContext,
): Promise<StaffWorkloadReportResponse> {
  return withTenantContext(actor.tenantId, buildStaffWorkloadReport);
}
