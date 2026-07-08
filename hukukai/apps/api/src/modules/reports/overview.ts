import type { ReportsOverviewResponse } from "@hukukai/contracts";
import { sql } from "drizzle-orm";
import { type Tx, withTenantContext } from "../../db";

type ActorContext = {
  tenantId: string;
};

type MatterStatusRow = {
  status: "open" | "waiting" | "closed" | "archived";
  count: number | string;
};

type DeadlineReportRows = {
  atRiskRows: CountRow[];
  needsReviewRows: CountRow[];
  overdueRows: CountRow[];
};

type UyapReportRows = {
  awaitingRows: CountRow[];
  failedRows: CountRow[];
};

type FinanceRow = {
  fee_kurus: number | string | null;
  expense_kurus: number | string | null;
  collection_kurus: number | string | null;
  adjustment_kurus: number | string | null;
  reversal_kurus: number | string | null;
  net_kurus: number | string | null;
};

type ComplianceRows = {
  activeRetentionRows: CountRow[];
  pendingComplianceJobRows: CountRow[];
  lastBackupRows: AuditOccurredRow[];
  lastRestoreDrillRows: AuditOccurredRow[];
};

type CountRow = {
  count: number | string;
};

type AuditOccurredRow = {
  occurred_at: Date | string | null;
};

export type ReportsOverviewRows = {
  generatedAt: Date;
  matterStatusRows: MatterStatusRow[];
  deadlines: DeadlineReportRows;
  uyap: UyapReportRows;
  financeRows: FinanceRow[];
  compliance: ComplianceRows;
};

function numberValue(value: number | string | null | undefined): number {
  return Number(value ?? 0);
}

function countValue(rows: CountRow[]): number {
  return numberValue(rows[0]?.count);
}

function isoOrNull(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : value;
}

export function composeReportsOverview(rows: ReportsOverviewRows): ReportsOverviewResponse {
  const matterCounts = {
    open: 0,
    waiting: 0,
    closed: 0,
    archived: 0,
  };

  for (const row of rows.matterStatusRows) {
    matterCounts[row.status] = numberValue(row.count);
  }

  const finance = rows.financeRows[0];

  return {
    generatedAt: rows.generatedAt.toISOString(),
    matters: matterCounts,
    deadlines: {
      atRisk: countValue(rows.deadlines.atRiskRows),
      needsReview: countValue(rows.deadlines.needsReviewRows),
      overdue: countValue(rows.deadlines.overdueRows),
    },
    uyap: {
      awaitingConfirmation: countValue(rows.uyap.awaitingRows),
      failed: countValue(rows.uyap.failedRows),
    },
    finance: {
      currency: "TRY",
      feeKurus: numberValue(finance?.fee_kurus),
      expenseKurus: numberValue(finance?.expense_kurus),
      collectionKurus: numberValue(finance?.collection_kurus),
      adjustmentKurus: numberValue(finance?.adjustment_kurus),
      reversalKurus: numberValue(finance?.reversal_kurus),
      netKurus: numberValue(finance?.net_kurus),
    },
    compliance: {
      activeRetentionPolicies: countValue(rows.compliance.activeRetentionRows),
      pendingComplianceJobs: countValue(rows.compliance.pendingComplianceJobRows),
      lastBackupAt: isoOrNull(rows.compliance.lastBackupRows[0]?.occurred_at),
      lastRestoreDrillAt: isoOrNull(rows.compliance.lastRestoreDrillRows[0]?.occurred_at),
    },
  };
}

async function buildReportsOverview(tx: Tx): Promise<ReportsOverviewResponse> {
  const matterStatusRows = await tx.execute<MatterStatusRow>(sql`
    select status, count(*)::int as count
    from matter
    where deleted_at is null
    group by status
  `);
  const atRiskRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from deadline
    where deleted_at is null
      and completed_at is null
      and due_at < now() + interval '3 days'
  `);
  const needsReviewRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from deadline
    where deleted_at is null
      and completed_at is null
      and confirmation = 'needs_review'
  `);
  const overdueRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from deadline
    where deleted_at is null
      and completed_at is null
      and due_at < now()
  `);
  const awaitingRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from job
    where kind in ('uyap_portal_assist', 'uyap_document_send', 'uyap_query', 'uets_ingest')
      and (status = 'awaiting_user' or (requires_user_confirmation and confirmed_at is null))
  `);
  const failedRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from job
    where kind in ('uyap_portal_assist', 'uyap_document_send', 'uyap_query', 'uets_ingest')
      and status = 'failed'
  `);
  const financeRows = await tx.execute<FinanceRow>(sql`
    select
      coalesce(sum(case when entry_type = 'fee' then amount_kurus else 0 end), 0)::bigint as fee_kurus,
      coalesce(sum(case when entry_type = 'expense' then amount_kurus else 0 end), 0)::bigint as expense_kurus,
      coalesce(sum(case when entry_type = 'collection' then amount_kurus else 0 end), 0)::bigint as collection_kurus,
      coalesce(sum(case when entry_type = 'adjustment' then amount_kurus else 0 end), 0)::bigint as adjustment_kurus,
      coalesce(sum(case when entry_type = 'reversal' then amount_kurus else 0 end), 0)::bigint as reversal_kurus,
      coalesce(sum(amount_kurus), 0)::bigint as net_kurus
    from ledger_entry
    where currency = 'TRY'
  `);
  const activeRetentionRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from retention_policy
    where is_active = true
  `);
  const pendingComplianceJobRows = await tx.execute<CountRow>(sql`
    select count(*)::int as count
    from job
    where kind in ('tenant_export', 'tenant_shred', 'retention_sweep', 'backup')
      and status in ('queued', 'awaiting_user', 'running', 'failed')
  `);
  const lastBackupRows = await tx.execute<AuditOccurredRow>(sql`
    select occurred_at
    from audit_event
    where action = 'system.backup'
    order by occurred_at desc
    limit 1
  `);
  const lastRestoreDrillRows = await tx.execute<AuditOccurredRow>(sql`
    select occurred_at
    from audit_event
    where action = 'system.restore_drill'
    order by occurred_at desc
    limit 1
  `);

  return composeReportsOverview({
    generatedAt: new Date(),
    matterStatusRows,
    deadlines: { atRiskRows, needsReviewRows, overdueRows },
    uyap: { awaitingRows, failedRows },
    financeRows,
    compliance: {
      activeRetentionRows,
      pendingComplianceJobRows,
      lastBackupRows,
      lastRestoreDrillRows,
    },
  });
}

export async function getReportsOverview(actor: ActorContext): Promise<ReportsOverviewResponse> {
  return withTenantContext(actor.tenantId, buildReportsOverview);
}
