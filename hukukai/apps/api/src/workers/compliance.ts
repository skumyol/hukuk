// KVKK compliance worker tasks — tenant export, crypto-shred, retention sweep
// SPEC-001 §6.9, launch-blockers L6/L7

import { eq, sql } from "drizzle-orm";
import { schema, withTenantContext, withTransaction } from "../db";

export const TENANT_EXPORT_RESOURCE_KEYS = [
  "clients",
  "matters",
  "parties",
  "courtFiles",
  "hearings",
  "deadlines",
  "tasks",
  "notes",
  "documents",
  "ledgerAccounts",
  "ledgerEntries",
  "auditEvents",
  "consentRecords",
  "processingBasisRecords",
  "retentionPolicies",
] as const;

export const TENANT_SHRED_DELETE_ORDER = [
  "citation_span",
  "ai_claim",
  "document_chunk",
  "document_version",
  "uyap_artifact",
  "document",
  "ai_run",
  "note",
  "task",
  "deadline_override",
  "deadline",
  "interim_decision",
  "hearing",
  "enforcement_file",
  "court_file",
  "party",
  "matter_assignment",
  "pinned_precedent",
  "ledger_entry",
  "ledger_account",
  "processing_basis_record",
  "consent_record",
  "processor_registry",
  "job",
  "refresh_token",
  "role_assignment",
  "permission_grant",
  "notification",
  "notification_pref",
  "calendar_token",
  "matter",
  "audit_event",
  "app_user",
  "client",
  "retention_policy",
] as const;

export const RETENTION_SWEEP_RESOURCE_TYPES = [
  "client",
  "matter",
  "party",
  "court_file",
  "hearing",
  "deadline",
  "task",
  "note",
  "document",
  "enforcement_file",
  "pinned_precedent",
] as const;

// ─── Tenant export: dump all tenant data as JSON ───

export async function tenantExportTask(payload: {
  jobId: string;
  tenantId: string;
}): Promise<{ success: boolean; downloadKey?: string; detail: string }> {
  const { tenantId, jobId } = payload;
  console.log(`[compliance] Starting tenant export for ${tenantId} (job ${jobId})…`);

  try {
    const data = await withTenantContext(tenantId, async (tx) => {
      const [
        clients,
        matters,
        parties,
        courtFiles,
        hearings,
        deadlines,
        tasks,
        notes,
        documents,
        ledgerAccounts,
        ledgerEntries,
        auditEvents,
        consentRecords,
        processingBasisRecords,
        retentionPolicies,
      ] = await Promise.all([
        tx.select().from(schema.client),
        tx.select().from(schema.matter),
        tx.select().from(schema.party),
        tx.select().from(schema.courtFile),
        tx.select().from(schema.hearing),
        tx.select().from(schema.deadline),
        tx.select().from(schema.task),
        tx.select().from(schema.note),
        tx.select().from(schema.document),
        tx.select().from(schema.ledgerAccount),
        tx.select().from(schema.ledgerEntry),
        tx.select().from(schema.auditEvent).where(eq(schema.auditEvent.tenantId, tenantId)),
        tx.select().from(schema.consentRecord),
        tx.select().from(schema.processingBasisRecord),
        tx.select().from(schema.retentionPolicy),
      ]);

      const exportData = {
        exportedAt: new Date().toISOString(),
        tenantId,
        clients,
        matters,
        parties,
        courtFiles,
        hearings,
        deadlines,
        tasks,
        notes,
        documents: documents.map((d) => ({
          ...d,
          // Don't include raw file bytes — just metadata + storage key
          storageKey: d.storageKey,
        })),
        ledgerAccounts,
        ledgerEntries,
        auditEvents,
        consentRecords,
        processingBasisRecords,
        retentionPolicies,
      };
      assertExportHasAllResources(exportData);
      return exportData;
    });

    const json = JSON.stringify(data, null, 2);
    const downloadKey = `exports/${tenantId}/${jobId}/tenant-export.json`;

    // Upload to object storage (using local storage adapter for now)
    const { getStorage } = await import("../modules/documents/storage");
    const storage = getStorage();
    await storage.putBytes(downloadKey, new TextEncoder().encode(json));

    console.log(`[compliance] Tenant export complete: ${downloadKey} (${json.length} bytes)`);

    return { success: true, downloadKey, detail: `Export complete: ${downloadKey}` };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[compliance] Tenant export failed:`, message);
    return { success: false, detail: `Export error: ${message}` };
  }
}

// ─── Tenant crypto-shred: hard-delete all tenant data ───

export async function tenantShredTask(payload: {
  jobId: string;
  tenantId: string;
}): Promise<{ success: boolean; detail: string }> {
  const { tenantId, jobId } = payload;
  console.log(`[compliance] Starting tenant crypto-shred for ${tenantId} (job ${jobId})…`);

  try {
    // Collect resource counts before deletion for audit
    const counts: Record<string, number> = {};

    await withTenantContext(tenantId, async (tx) => {
      // Delete in dependency order (children first)
      const deleteOrder = [
        { table: schema.citationSpan, label: "citation_span" },
        { table: schema.aiClaim, label: "ai_claim" },
        { table: schema.documentChunk, label: "document_chunk" },
        { table: schema.documentVersion, label: "document_version" },
        { table: schema.uyapArtifact, label: "uyap_artifact" },
        { table: schema.document, label: "document" },
        { table: schema.aiRun, label: "ai_run" },
        { table: schema.note, label: "note" },
        { table: schema.task, label: "task" },
        { table: schema.deadlineOverride, label: "deadline_override" },
        { table: schema.deadline, label: "deadline" },
        { table: schema.interimDecision, label: "interim_decision" },
        { table: schema.hearing, label: "hearing" },
        { table: schema.enforcementFile, label: "enforcement_file" },
        { table: schema.courtFile, label: "court_file" },
        { table: schema.party, label: "party" },
        { table: schema.matterAssignment, label: "matter_assignment" },
        { table: schema.pinnedPrecedent, label: "pinned_precedent" },
        { table: schema.ledgerEntry, label: "ledger_entry" },
        { table: schema.ledgerAccount, label: "ledger_account" },
        { table: schema.processingBasisRecord, label: "processing_basis_record" },
        { table: schema.consentRecord, label: "consent_record" },
        {
          table: schema.processorRegistry,
          label: "processor_registry",
          tenantScopedOnly: true,
        },
        { table: schema.job, label: "job" },
        { table: schema.refreshToken, label: "refresh_token" },
        { table: schema.roleAssignment, label: "role_assignment" },
        { table: schema.permissionGrant, label: "permission_grant" },
        { table: schema.notification, label: "notification" },
        { table: schema.notificationPref, label: "notification_pref" },
        { table: schema.calendarToken, label: "calendar_token" },
        { table: schema.matter, label: "matter" },
        { table: schema.auditEvent, label: "audit_event" },
        { table: schema.appUser, label: "app_user" },
        { table: schema.client, label: "client" },
        { table: schema.retentionPolicy, label: "retention_policy" },
      ];
      assertShredDeleteOrder(deleteOrder.map((item) => item.label));

      for (const { table, label, tenantScopedOnly } of deleteOrder) {
        const deleteQuery = tx.delete(table);
        const result = await (tenantScopedOnly
          ? deleteQuery.where(sql`${table.tenantId} is not null`)
          : deleteQuery
        ).returning({ id: table.id });
        counts[label] = result.length;
      }
    });

    // Delete object storage blobs for this tenant
    try {
      const { getStorage } = await import("../modules/documents/storage");
      const storage = getStorage();
      const deletedPrefixes = storage.deletePrefix ? await storage.deletePrefix(tenantId) : 0;
      console.log(
        `[compliance] Object storage cleanup for tenant ${tenantId}: deleted ${deletedPrefixes} prefix(es)`,
      );
    } catch (err) {
      console.warn(`[compliance] Object storage cleanup failed (non-blocking):`, err);
    }

    // Write system-level audit event (tenant_id=null — the tenant's own audit table is gone)
    await withTransaction(async (tx) => {
      await tx.insert(schema.auditEvent).values({
        tenantId: sql`null`,
        actorUserId: null,
        action: "tenant.shred",
        resourceType: "tenant",
        resourceId: tenantId,
        metadata: { tenantId, shreddedAt: new Date().toISOString(), resourceCounts: counts },
        prevHash: null,
        rowHash: null,
      });
    });

    console.log(`[compliance] Tenant crypto-shred complete for ${tenantId}. Counts:`, counts);
    return {
      success: true,
      detail: `Shred complete. Deleted ${Object.values(counts).reduce((a, b) => a + b, 0)} records.`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[compliance] Tenant crypto-shred failed:`, message);
    return { success: false, detail: `Shred error: ${message}` };
  }
}

// ─── Retention sweep: hard-delete soft-deleted resources past retention period ───

export async function retentionSweepTask(payload: {
  jobId: string;
  tenantId: string;
}): Promise<{ success: boolean; detail: string }> {
  const { tenantId, jobId } = payload;
  console.log(`[compliance] Starting retention sweep for ${tenantId} (job ${jobId})…`);

  try {
    // Read retention policies for this tenant
    const policies = await withTenantContext(tenantId, async (tx) => {
      return tx
        .select()
        .from(schema.retentionPolicy)
        .where(eq(schema.retentionPolicy.isActive, true));
    });

    if (policies.length === 0) {
      console.log(`[compliance] No retention policies for tenant ${tenantId}, skipping sweep.`);
      return { success: true, detail: "No retention policies configured" };
    }

    // Use raw SQL per resource type to avoid Drizzle per-table type incompatibility.
    // Each table has deleted_at, legal_hold columns (SPEC-001 §3).
    const validResourceTypes = new Set<string>(RETENTION_SWEEP_RESOURCE_TYPES);

    const totalDeleted: Record<string, number> = {};

    for (const policy of policies) {
      if (!policy.retainDays) continue;
      if (!validResourceTypes.has(policy.resourceType)) continue;

      // Raw SQL: hard-delete soft-deleted rows past retention period, excluding legal_hold
      const result = await withTenantContext(tenantId, async (tx) => {
        return tx.execute(sql`
          delete from ${sql.identifier(policy.resourceType)}
          where deleted_at is not null
            and deleted_at + (${policy.retainDays} || ' days')::interval < now()
            and legal_hold = false
          returning id
        `);
      });

      const rows = result as unknown as Array<{ id: string }>;
      const count = rows.length;

      if (count > 0) {
        totalDeleted[policy.resourceType] = count;

        // Write audit event
        await withTenantContext(tenantId, async (tx) => {
          await tx.insert(schema.auditEvent).values({
            tenantId,
            actorUserId: null,
            action: "retention.hard_delete",
            resourceType: policy.resourceType,
            metadata: { count, policyId: policy.id, retainDays: policy.retainDays },
          });
        });
      }
    }

    const total = Object.values(totalDeleted).reduce((a, b) => a + b, 0);
    console.log(
      `[compliance] Retention sweep complete for ${tenantId}. Deleted ${total} records.`,
      totalDeleted,
    );
    return {
      success: true,
      detail: `Sweep complete. Deleted ${total} records: ${JSON.stringify(totalDeleted)}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[compliance] Retention sweep failed:`, message);
    return { success: false, detail: `Sweep error: ${message}` };
  }
}

type TenantExportData = Record<string, unknown>;

export function assertExportHasAllResources(data: TenantExportData): void {
  const missing = TENANT_EXPORT_RESOURCE_KEYS.filter((key) => !(key in data));
  if (missing.length > 0) {
    throw new Error(`Tenant export missing resource key(s): ${missing.join(", ")}`);
  }
}

export function assertShredDeleteOrder(labels: readonly string[]): void {
  const index = new Map(labels.map((label, order) => [label, order]));
  const before = (child: string, parent: string) => {
    const childIndex = index.get(child);
    const parentIndex = index.get(parent);
    if (childIndex === undefined || parentIndex === undefined) {
      throw new Error(`Tenant shred delete order missing ${child} or ${parent}`);
    }
    if (childIndex >= parentIndex) {
      throw new Error(`Tenant shred delete order must delete ${child} before ${parent}`);
    }
  };

  before("citation_span", "document_chunk");
  before("citation_span", "document");
  before("citation_span", "ai_run");
  before("ai_claim", "ai_run");
  before("document_chunk", "document");
  before("document_version", "document");
  before("uyap_artifact", "document");
  before("uyap_artifact", "job");
  before("document", "job");
  before("deadline_override", "deadline");
  before("interim_decision", "hearing");
  before("hearing", "court_file");
  before("enforcement_file", "party");
  before("enforcement_file", "matter");
  before("party", "matter");
  before("party", "client");
  before("court_file", "matter");
  before("matter_assignment", "matter");
  before("pinned_precedent", "matter");
  before("ledger_entry", "ledger_account");
  before("ledger_account", "matter");
  before("ledger_account", "client");
  before("processing_basis_record", "processor_registry");
  before("processing_basis_record", "consent_record");
  before("processing_basis_record", "client");
  before("consent_record", "client");
  before("job", "app_user");
  before("refresh_token", "app_user");
  before("role_assignment", "app_user");
  before("permission_grant", "app_user");
  before("notification", "app_user");
  before("notification_pref", "app_user");
  before("calendar_token", "app_user");
  before("audit_event", "app_user");
  before("matter", "app_user");
  before("matter", "client");
}
