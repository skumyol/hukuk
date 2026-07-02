import type { DashboardResponse } from "@hukukai/contracts";
import type { Job, Matter } from "@hukukai/domain";
import { sql } from "drizzle-orm";
import { type Tx, withTenantContext } from "../../db";

type CountRow = { count: number | string };

type MatterRow = {
  id: string;
  tenant_id: string;
  client_id: string;
  title: string;
  kind: Matter["kind"];
  status: Matter["status"];
  owner_user_id: string | null;
  opened_on: string | Date | null;
  reference_code: string | null;
  created_at: Date;
  updated_at: Date;
};

type JobRow = {
  id: string;
  tenant_id: string;
  matter_id: string | null;
  kind: Job["kind"];
  status: Job["status"];
  requires_user_confirmation: boolean;
  attempts: number;
  error: string | null;
  dead_letter: boolean;
  created_at: Date;
  updated_at: Date;
};

type DeadlineQueueRow = {
  id: string;
  label: string;
  due_at: Date;
  confirmation: "confirmed" | "needs_review";
  source: string;
};

type JobQueueRow = {
  id: string;
  kind: string;
  status: string;
  attempts: number;
};

export type DashboardSummaryRows = {
  openMatterRows: CountRow[];
  hearingTodayRows: CountRow[];
  atRiskDeadlineRows: CountRow[];
  awaitingUyapRows: CountRow[];
  recentMatterRows: MatterRow[];
  recentJobRows: JobRow[];
  deadlineQueueRows: DeadlineQueueRow[];
  jobQueueRows: JobQueueRow[];
};

function countValue(rows: CountRow[]): number {
  return Number(rows[0]?.count ?? 0);
}

function toIso(value: Date | string | null | undefined): string | undefined {
  if (!value) return undefined;
  if (value instanceof Date) return value.toISOString();
  return value;
}

function toMatter(row: MatterRow): Matter {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    clientId: row.client_id,
    title: row.title,
    kind: row.kind,
    status: row.status,
    ownerUserId: row.owner_user_id ?? undefined,
    openedOn: toIso(row.opened_on),
    referenceCode: row.reference_code ?? undefined,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

function toJob(row: JobRow): Job {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    matterId: row.matter_id ?? undefined,
    kind: row.kind,
    status: row.status,
    requiresUserConfirmation: row.requires_user_confirmation,
    attempts: row.attempts,
    deadLetter: row.dead_letter ?? false,
    error: row.error ?? undefined,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

export function composeDashboardSummary(rows: DashboardSummaryRows): DashboardResponse {
  const {
    openMatterRows,
    hearingTodayRows,
    atRiskDeadlineRows,
    awaitingUyapRows,
    recentMatterRows,
    recentJobRows,
    deadlineQueueRows,
    jobQueueRows,
  } = rows;

  const deadlineItems = deadlineQueueRows.map((row) => ({
    id: `deadline:${row.id}`,
    title: row.label,
    owner: row.confirmation === "needs_review" ? "Avukat incelemesi" : "Operasyon",
    status: `${row.source} · ${row.confirmation} · ${row.due_at.toISOString()}`,
    risk: "high" as const,
  }));

  const jobItems = jobQueueRows.map((row) => ({
    id: `job:${row.id}`,
    title: `UYAP işi: ${row.kind}`,
    owner: row.status === "awaiting_user" ? "Kullanıcı onayı" : "Operasyon",
    status: `${row.status} · deneme ${row.attempts}`,
    risk: row.status === "failed" ? ("high" as const) : ("normal" as const),
  }));

  return {
    metrics: [
      { label: "Açık dava", value: String(countValue(openMatterRows)) },
      { label: "Bugünkü duruşma", value: String(countValue(hearingTodayRows)) },
      { label: "Riskli süre", value: String(countValue(atRiskDeadlineRows)) },
      { label: "Onay bekleyen UYAP işi", value: String(countValue(awaitingUyapRows)) },
    ],
    workQueue: [...deadlineItems, ...jobItems].slice(0, 8),
    recentMatters: recentMatterRows.map(toMatter),
    jobs: recentJobRows.map(toJob),
  };
}

async function buildDashboardSummary(tx: Tx): Promise<DashboardResponse> {
  const openMatterRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from matter
    where deleted_at is null
      and status in ('open', 'waiting')
  `);
  const hearingTodayRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from hearing
    where deleted_at is null
      and scheduled_at >= date_trunc('day', now())
      and scheduled_at < date_trunc('day', now()) + interval '1 day'
  `);
  const atRiskDeadlineRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from deadline
    where deleted_at is null
      and completed_at is null
      and due_at < now() + interval '3 days'
  `);
  const awaitingUyapRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from job
    where kind in ('uyap_portal_assist', 'uyap_document_send', 'uyap_query', 'uets_ingest')
      and (status = 'awaiting_user' or (requires_user_confirmation and confirmed_at is null))
  `);
  const recentMatterRows = await tx.execute<MatterRow>(sql`
    select
      id,
      tenant_id,
      client_id,
      title,
      kind,
      status,
      owner_user_id,
      opened_on,
      reference_code,
      created_at,
      updated_at
    from matter
    where deleted_at is null
    order by updated_at desc
    limit 5
  `);
  const recentJobRows = await tx.execute<JobRow>(sql`
    select
      id,
      tenant_id,
      matter_id,
      kind,
      status,
      requires_user_confirmation,
      attempts,
      error,
      dead_letter,
      created_at,
      updated_at
    from job
    order by created_at desc
    limit 5
  `);
  const deadlineQueueRows = await tx.execute<DeadlineQueueRow>(sql`
    select id, label, due_at, confirmation, source
    from deadline
    where deleted_at is null
      and completed_at is null
      and due_at < now() + interval '7 days'
    order by due_at asc
    limit 5
  `);
  const jobQueueRows = await tx.execute<JobQueueRow>(sql`
    select id, kind, status, attempts
    from job
    where kind in ('uyap_portal_assist', 'uyap_document_send', 'uyap_query', 'uets_ingest')
      and status in ('awaiting_user', 'failed', 'running')
    order by created_at desc
    limit 5
  `);

  return composeDashboardSummary({
    openMatterRows,
    hearingTodayRows,
    atRiskDeadlineRows,
    awaitingUyapRows,
    recentMatterRows,
    recentJobRows,
    deadlineQueueRows,
    jobQueueRows,
  });
}

export async function getDashboardSummary(tenantId: string): Promise<DashboardResponse> {
  return withTenantContext(tenantId, buildDashboardSummary);
}
