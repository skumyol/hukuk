// SPEC-007 §5 (D22) — Backup & restore drill worker tasks
// Shells out to scripts/backup.sh and scripts/restore-drill.sh
// Writes system-level audit events (tenant_id=null) for observability.

import { desc, eq, sql } from "drizzle-orm";
import { db, schema, withTransaction } from "../db";

const SCRIPTS_DIR = process.env.HUKUKAI_SCRIPTS_DIR ?? "../../scripts";

type ShellResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

async function runScript(scriptPath: string): Promise<ShellResult> {
  const proc = Bun.spawn(["bash", scriptPath], {
    stdout: "pipe",
    stderr: "pipe",
    env: { ...(process.env as Record<string, string>) },
  });

  const [stdout, stderr] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
  ]);
  const exitCode = await proc.exited;

  return { exitCode, stdout, stderr };
}

async function writeSystemAuditEvent(input: {
  action: string;
  resourceType: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  await withTransaction(async (tx) => {
    // System-level audit: tenant_id is null (not tenant-scoped)
    await tx.insert(schema.auditEvent).values({
      tenantId: sql`null`,
      actorUserId: null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      metadata: input.metadata ?? {},
      prevHash: null,
      rowHash: null,
    });
  });
}

export async function backupTask(payload: {
  jobId: string;
  tenantId: string;
}): Promise<{ success: boolean; detail: string }> {
  const scriptPath = `${SCRIPTS_DIR}/backup.sh`;
  console.log(`[backup] Starting backup (job ${payload.jobId})…`);

  try {
    const result = await runScript(scriptPath);

    if (result.exitCode === 0) {
      await writeSystemAuditEvent({
        action: "system.backup",
        resourceType: "backup",
        resourceId: payload.jobId,
        metadata: {
          exitCode: 0,
          stdout: result.stdout.slice(-2000),
        },
      });
      console.log("[backup] Backup completed successfully.");
      return { success: true, detail: "Backup completed successfully" };
    }

    await writeSystemAuditEvent({
      action: "system.backup",
      resourceType: "backup",
      resourceId: payload.jobId,
      metadata: {
        exitCode: result.exitCode,
        stdout: result.stdout.slice(-2000),
        stderr: result.stderr.slice(-2000),
      },
    });
    console.error(`[backup] Backup failed with exit code ${result.exitCode}:`, result.stderr);
    return {
      success: false,
      detail: `Backup failed (exit ${result.exitCode}): ${result.stderr.slice(-500)}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await writeSystemAuditEvent({
      action: "system.backup",
      resourceType: "backup",
      resourceId: payload.jobId,
      metadata: { error: message },
    });
    console.error("[backup] Backup threw error:", message);
    return { success: false, detail: `Backup error: ${message}` };
  }
}

export async function restoreDrillTask(payload: {
  jobId: string;
  tenantId: string;
}): Promise<{ success: boolean; detail: string }> {
  const scriptPath = `${SCRIPTS_DIR}/restore-drill.sh`;
  console.log(`[restore-drill] Starting restore drill (job ${payload.jobId})…`);

  try {
    const result = await runScript(scriptPath);

    if (result.exitCode === 0) {
      await writeSystemAuditEvent({
        action: "system.restore_drill",
        resourceType: "backup",
        resourceId: payload.jobId,
        metadata: {
          exitCode: 0,
          stdout: result.stdout.slice(-2000),
        },
      });
      console.log("[restore-drill] Restore drill completed successfully.");
      return { success: true, detail: "Restore drill completed successfully" };
    }

    await writeSystemAuditEvent({
      action: "system.restore_drill",
      resourceType: "backup",
      resourceId: payload.jobId,
      metadata: {
        exitCode: result.exitCode,
        stdout: result.stdout.slice(-2000),
        stderr: result.stderr.slice(-2000),
      },
    });
    console.error(
      `[restore-drill] Restore drill failed with exit code ${result.exitCode}:`,
      result.stderr,
    );
    return {
      success: false,
      detail: `Restore drill failed (exit ${result.exitCode}): ${result.stderr.slice(-500)}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await writeSystemAuditEvent({
      action: "system.restore_drill",
      resourceType: "backup",
      resourceId: payload.jobId,
      metadata: { error: message },
    });
    console.error("[restore-drill] Restore drill threw error:", message);
    return { success: false, detail: `Restore drill error: ${message}` };
  }
}

export type BackupStatus = {
  lastBackup: {
    occurredAt: string | null;
    success: boolean;
    detail: string | null;
  };
  lastRestoreDrill: {
    occurredAt: string | null;
    success: boolean;
    detail: string | null;
  };
};

type BackupAuditRow = {
  occurredAt: Date;
  metadata: unknown;
};

export function buildBackupStatusFromAuditRows(
  lastBackup: BackupAuditRow | undefined,
  lastDrill: BackupAuditRow | undefined,
): BackupStatus {
  const backupMeta = lastBackup?.metadata as Record<string, unknown> | undefined;
  const drillMeta = lastDrill?.metadata as Record<string, unknown> | undefined;

  return {
    lastBackup: {
      occurredAt: lastBackup?.occurredAt.toISOString() ?? null,
      success: backupMeta?.exitCode === 0,
      detail: backupMeta
        ? backupMeta.exitCode === 0
          ? "Success"
          : `Exit code ${backupMeta.exitCode}`
        : null,
    },
    lastRestoreDrill: {
      occurredAt: lastDrill?.occurredAt.toISOString() ?? null,
      success: drillMeta?.exitCode === 0,
      detail: drillMeta
        ? drillMeta.exitCode === 0
          ? "Success"
          : `Exit code ${drillMeta.exitCode}`
        : null,
    },
  };
}

export async function getBackupStatus(): Promise<BackupStatus> {
  // Query system-level audit events (tenant_id is null)
  const lastBackup = await db
    .select({
      occurredAt: schema.auditEvent.occurredAt,
      metadata: schema.auditEvent.metadata,
    })
    .from(schema.auditEvent)
    .where(eq(schema.auditEvent.action, "system.backup"))
    .orderBy(desc(schema.auditEvent.occurredAt))
    .limit(1);

  const lastDrill = await db
    .select({
      occurredAt: schema.auditEvent.occurredAt,
      metadata: schema.auditEvent.metadata,
    })
    .from(schema.auditEvent)
    .where(eq(schema.auditEvent.action, "system.restore_drill"))
    .orderBy(desc(schema.auditEvent.occurredAt))
    .limit(1);

  return buildBackupStatusFromAuditRows(lastBackup[0], lastDrill[0]);
}
