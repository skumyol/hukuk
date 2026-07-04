import { desc, eq, sql } from "drizzle-orm";
import type { Tx } from "../../db";
import { schema } from "../../db";

// SPEC-001 §6.9 — Audit writer
// Every mutating API method calls writeAuditEvent in the same transaction.
// The app DB role has INSERT-only on audit_event (no UPDATE/DELETE).

export type AuditEventInput = {
  actorUserId?: string | null;
  action: string; // e.g. "matter.create", "auth.login"
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
};

// Optional hash-chain: prev_hash = hash of previous row in tenant, row_hash = hash of this row
// This provides tamper-evidence (SPEC-001 §6.9 open question re: hash-chaining)
async function computeHashes(
  tx: Tx,
  tenantId: string,
  input: AuditEventInput,
): Promise<{ prevHash: string | null; rowHash: string }> {
  // Get the last audit event's hash for this tenant
  const lastEvent = await tx
    .select({ rowHash: schema.auditEvent.rowHash })
    .from(schema.auditEvent)
    .where(eq(schema.auditEvent.tenantId, tenantId))
    .orderBy(desc(schema.auditEvent.occurredAt))
    .limit(1);

  const prevHash = lastEvent[0]?.rowHash ?? null;

  // Compute row hash: SHA-256 of canonical representation
  const canonical = JSON.stringify({
    tenantId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId ?? null,
    occurredAt: new Date().toISOString(),
    prevHash,
  });

  const encoder = new TextEncoder();
  const data = encoder.encode(canonical);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const rowHash = Array.from(new Uint8Array(hashBuffer), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");

  return { prevHash, rowHash };
}

export async function writeAuditEvent(tx: Tx, input: AuditEventInput): Promise<void> {
  // Get tenant_id from the current transaction context
  // Since we're inside withTenantContext, app.current_tenant is set
  const tenantResult = await tx.execute(
    sql`select nullif(current_setting('app.current_tenant', true), '')::uuid as tenant_id`,
  );
  const tenantId = (tenantResult as unknown as Array<{ tenant_id: string }>)[0].tenant_id;
  if (!tenantId) {
    throw new Error("tenant context is required to write audit_event");
  }

  const { prevHash, rowHash } = await computeHashes(tx, tenantId, input);

  await tx.insert(schema.auditEvent).values({
    tenantId,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    metadata: input.metadata ?? {},
    prevHash,
    rowHash,
  });
}
