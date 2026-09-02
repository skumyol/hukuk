// KVKK compliance — per-tenant data export, crypto-shred, retention policy CRUD
// SPEC-001 §6.9, launch-blockers L6/L7

import type {
  RetentionPolicyItem,
  RetentionResourceType,
  RetentionRunResponse,
  TenantExportResponse,
  TenantShredResponse,
} from "@hukukai/contracts";
import { and, eq, isNull, sql } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

// In-memory confirm tokens for shred (single-use, 5-min TTL)
const shredConfirmTokens = new Map<string, { tenantId: string; expiresAt: number }>();

// ─── Per-tenant data export ───

export async function tenantExport(actor: ActorContext): Promise<TenantExportResponse> {
  const jobId = await enqueue({
    kind: "tenant_export",
    tenantId: actor.tenantId,
    payload: {},
    createdByUserId: actor.userId,
    idempotencyKey: `tenant_export_${actor.tenantId}_${Date.now()}`,
  });

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "tenant.export",
      resourceType: "tenant",
      resourceId: actor.tenantId,
      metadata: { jobId },
    });
  });

  return { jobId, status: "queued" };
}

// ─── Per-tenant crypto-shred (two-step confirmation) ───

export async function tenantShred(
  actor: ActorContext,
  confirmToken?: string,
): Promise<TenantShredResponse> {
  // Step 2: confirm with token
  if (confirmToken) {
    const entry = shredConfirmTokens.get(confirmToken);
    if (!entry) {
      throw new ApiErrorException(ErrorCodes.VALIDATION_ERROR, "Invalid or expired confirm token");
    }
    shredConfirmTokens.delete(confirmToken);

    if (entry.expiresAt < Date.now()) {
      throw new ApiErrorException(ErrorCodes.VALIDATION_ERROR, "Confirm token expired");
    }
    if (entry.tenantId !== actor.tenantId) {
      throw new ApiErrorException(ErrorCodes.FORBIDDEN, "Token does not match tenant");
    }

    // Check no legal holds
    await checkNoLegalHolds(actor.tenantId);

    const jobId = await enqueue({
      kind: "tenant_shred",
      tenantId: actor.tenantId,
      payload: {},
      createdByUserId: actor.userId,
      idempotencyKey: `tenant_shred_${actor.tenantId}`,
    });

    return { jobId, status: "queued" };
  }

  // Step 1: issue confirm token
  const token = crypto.randomUUID();
  shredConfirmTokens.set(token, {
    tenantId: actor.tenantId,
    expiresAt: Date.now() + 5 * 60 * 1000, // 5 minutes
  });

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "tenant.shred_requested",
      resourceType: "tenant",
      resourceId: actor.tenantId,
    });
  });

  return { confirmToken: token, status: "confirmation_required" };
}

// ─── Legal hold check ───

async function checkNoLegalHolds(tenantId: string): Promise<void> {
  const tables = [
    { table: schema.client, label: "client" },
    { table: schema.matter, label: "matter" },
    { table: schema.party, label: "party" },
    { table: schema.courtFile, label: "court_file" },
    { table: schema.hearing, label: "hearing" },
    { table: schema.deadline, label: "deadline" },
    { table: schema.task, label: "task" },
    { table: schema.note, label: "note" },
    { table: schema.document, label: "document" },
  ];

  for (const { table, label } of tables) {
    const result = await withTenantContext(tenantId, async (tx) => {
      return tx
        .select({ count: sql<number>`count(*)` })
        .from(table)
        .where(and(eq(table.legalHold, true), isNull(table.deletedAt)));
    });
    const count = Number(result[0]?.count ?? 0);
    if (count > 0) {
      throw new ApiErrorException(
        ErrorCodes.CONFLICT,
        `Cannot shred tenant: ${count} ${label} record(s) under legal hold`,
        undefined,
        409,
      );
    }
  }
}

// ─── Retention policy CRUD ───

export async function listRetentionPolicies(
  actor: ActorContext,
): Promise<{ items: RetentionPolicyItem[] }> {
  const rows = await withTenantContext(actor.tenantId, async (tx) => {
    return tx
      .select()
      .from(schema.retentionPolicy)
      .where(eq(schema.retentionPolicy.isActive, true))
      .orderBy(schema.retentionPolicy.resourceType);
  });

  return {
    items: rows.map((r) => ({
      id: r.id,
      resourceType: r.resourceType as RetentionResourceType,
      retainDays: r.retainDays,
      action: r.action,
      isActive: r.isActive,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
  };
}

export async function createRetentionPolicy(
  actor: ActorContext,
  input: {
    resourceType: RetentionResourceType;
    retainDays?: number;
    action?: string;
  },
): Promise<RetentionPolicyItem> {
  const [row] = await withTenantContext(actor.tenantId, async (tx) => {
    const [r] = await tx
      .insert(schema.retentionPolicy)
      .values({
        tenantId: actor.tenantId,
        resourceType: input.resourceType,
        retainDays: input.retainDays ?? null,
        action: input.action ?? null,
        isActive: true,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "retention.policy.create",
      resourceType: "retention_policy",
      resourceId: r.id,
      metadata: {
        resourceType: input.resourceType,
        retainDays: input.retainDays,
        action: input.action,
      },
    });

    return [r];
  });

  return {
    id: row.id,
    resourceType: row.resourceType as RetentionResourceType,
    retainDays: row.retainDays,
    action: row.action,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function updateRetentionPolicy(
  actor: ActorContext,
  input: {
    id: string;
    retainDays?: number;
    action?: string;
    isActive?: boolean;
  },
): Promise<RetentionPolicyItem> {
  const [row] = await withTenantContext(actor.tenantId, async (tx) => {
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.retainDays !== undefined) updates.retainDays = input.retainDays;
    if (input.action !== undefined) updates.action = input.action;
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const [r] = await tx
      .update(schema.retentionPolicy)
      .set(updates)
      .where(eq(schema.retentionPolicy.id, input.id))
      .returning();

    if (!r) throw new ApiErrorException(ErrorCodes.NOT_FOUND, "Retention policy not found");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "retention.policy.update",
      resourceType: "retention_policy",
      resourceId: r.id,
      metadata: updates,
    });

    return [r];
  });

  return {
    id: row.id,
    resourceType: row.resourceType as RetentionResourceType,
    retainDays: row.retainDays,
    action: row.action,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function deleteRetentionPolicy(
  actor: ActorContext,
  id: string,
): Promise<{ deleted: true }> {
  await withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .delete(schema.retentionPolicy)
      .where(eq(schema.retentionPolicy.id, id))
      .returning({ id: schema.retentionPolicy.id });

    if (!row) throw new ApiErrorException(ErrorCodes.NOT_FOUND, "Retention policy not found");

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "retention.policy.delete",
      resourceType: "retention_policy",
      resourceId: id,
    });
  });

  return { deleted: true };
}

// ─── Retention sweep trigger ───

export async function runRetentionSweep(actor: ActorContext): Promise<RetentionRunResponse> {
  const jobId = await enqueue({
    kind: "retention_sweep",
    tenantId: actor.tenantId,
    payload: {},
    createdByUserId: actor.userId,
    idempotencyKey: `retention_sweep_${actor.tenantId}_${Date.now()}`,
  });

  await withTenantContext(actor.tenantId, async (tx) => {
    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "retention.sweep_triggered",
      resourceType: "retention_policy",
      metadata: { jobId },
    });
  });

  return { jobId, status: "queued" };
}
