import type { JobKind, JobStatus } from "@hukukai/domain";
import { and, eq, lte, ne } from "drizzle-orm";
import { makeWorkerUtils, type TaskList } from "graphile-worker";
import postgres from "postgres";
import { schema, type Tx, withTenantContext } from "../db";
import { notifyEvent } from "../modules/events/bridge";

// SPEC-008 — Queue interface (swappable to pg-boss/SQS behind this interface)
export interface Queue {
  enqueue(params: EnqueueParams): Promise<string>;
}

export type EnqueueParams = {
  kind: JobKind;
  payload: Record<string, unknown>;
  tenantId: string;
  matterId?: string;
  requiresUserConfirmation?: boolean;
  idempotencyKey?: string;
  createdByUserId?: string;
};

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

let workerUtils: Awaited<ReturnType<typeof makeWorkerUtils>> | null = null;

// Separate connection for NOTIFY (worker process → API process)
const notifySql = postgres(connectionString, { max: 1, prepare: false });

async function emitJobEvent(
  tenantId: string,
  jobId: string,
  kind: string,
  status: JobStatus,
  createdByUserId?: string,
): Promise<void> {
  try {
    await notifyEvent(notifySql, tenantId, createdByUserId, {
      type: "job.updated",
      jobId,
      kind: kind as JobKind,
      status,
    });
  } catch (err) {
    console.error("[queue] failed to emit job event:", err);
  }
}

async function getWorkerUtils() {
  if (!workerUtils) {
    workerUtils = await makeWorkerUtils({ connectionString });
    await workerUtils.migrate();
  }
  return workerUtils;
}

// SPEC-008 §5 — Per-kind configuration: maxAttempts, backoff, concurrency
export type JobKindConfig = {
  maxAttempts: number;
  concurrency?: number;
  leaseTimeoutMs?: number;
};

const defaultConfig: JobKindConfig = {
  maxAttempts: 3,
  concurrency: 5,
  leaseTimeoutMs: 5 * 60 * 1000,
};

const kindConfigs: Partial<Record<JobKind, JobKindConfig>> = {
  document_process: { maxAttempts: 3, concurrency: 3, leaseTimeoutMs: 10 * 60 * 1000 },
  uyap_portal_assist: { maxAttempts: 2, concurrency: 2, leaseTimeoutMs: 5 * 60 * 1000 },
  uyap_document_send: { maxAttempts: 2, concurrency: 2, leaseTimeoutMs: 5 * 60 * 1000 },
  uyap_query: { maxAttempts: 3, concurrency: 3 },
  ai_run: { maxAttempts: 2, concurrency: 2, leaseTimeoutMs: 10 * 60 * 1000 },
  transcribe: { maxAttempts: 2, concurrency: 1, leaseTimeoutMs: 30 * 60 * 1000 },
  export: { maxAttempts: 3, concurrency: 1 },
  backup: { maxAttempts: 2, concurrency: 1 },
  holiday_sync: { maxAttempts: 3, concurrency: 1 },
  tenant_export: { maxAttempts: 2, concurrency: 1, leaseTimeoutMs: 10 * 60 * 1000 },
  tenant_shred: { maxAttempts: 1, concurrency: 1, leaseTimeoutMs: 30 * 60 * 1000 },
  retention_sweep: { maxAttempts: 2, concurrency: 1, leaseTimeoutMs: 10 * 60 * 1000 },
};

export function getKindConfig(kind: string): JobKindConfig {
  return kindConfigs[kind as JobKind] ?? defaultConfig;
}

// SPEC-008 §4 — enqueue creates a `job` row (business-facing) + enqueues to Graphile
export async function enqueue(params: EnqueueParams): Promise<string> {
  const utils = await getWorkerUtils();
  const config = getKindConfig(params.kind);

  const jobId = await withTenantContext(params.tenantId, async (tx) => {
    // SPEC-008 §10.4 — idempotency dedup
    if (params.idempotencyKey) {
      const [existing] = await tx
        .select({ id: schema.job.id })
        .from(schema.job)
        .where(
          and(
            eq(schema.job.tenantId, params.tenantId),
            eq(schema.job.idempotencyKey, params.idempotencyKey),
            ne(schema.job.status, "cancelled"),
          ),
        )
        .limit(1);

      if (existing) {
        return existing.id;
      }
    }

    const [jobRow] = await tx
      .insert(schema.job)
      .values({
        tenantId: params.tenantId,
        kind: params.kind,
        status: params.requiresUserConfirmation ? "awaiting_user" : "queued",
        matterId: params.matterId,
        payload: params.payload,
        requiresUserConfirmation: params.requiresUserConfirmation ?? false,
        createdByUserId: params.createdByUserId,
        idempotencyKey: params.idempotencyKey,
        maxAttempts: config.maxAttempts,
      })
      .returning({ id: schema.job.id });

    return jobRow.id;
  });

  await utils.addJob(params.kind, {
    jobId,
    tenantId: params.tenantId,
    ...params.payload,
  });

  return jobId;
}

// SPEC-008 §10.4 — enqueueInTx: insert job row in the caller's transaction (outbox atomic)
export async function enqueueInTx(tx: Tx, params: EnqueueParams): Promise<string> {
  const config = getKindConfig(params.kind);

  if (params.idempotencyKey) {
    const [existing] = await tx
      .select({ id: schema.job.id })
      .from(schema.job)
      .where(
        and(
          eq(schema.job.tenantId, params.tenantId),
          eq(schema.job.idempotencyKey, params.idempotencyKey),
          ne(schema.job.status, "cancelled"),
        ),
      )
      .limit(1);

    if (existing) {
      return existing.id;
    }
  }

  const [jobRow] = await tx
    .insert(schema.job)
    .values({
      tenantId: params.tenantId,
      kind: params.kind,
      status: params.requiresUserConfirmation ? "awaiting_user" : "queued",
      matterId: params.matterId,
      payload: params.payload,
      requiresUserConfirmation: params.requiresUserConfirmation ?? false,
      createdByUserId: params.createdByUserId,
      idempotencyKey: params.idempotencyKey,
      maxAttempts: config.maxAttempts,
    })
    .returning({ id: schema.job.id });

  return jobRow.id;
}

// SPEC-008 §10.4 — dispatchToGraphile: enqueue to Graphile after tx commits
export async function dispatchToGraphile(
  jobId: string,
  kind: string,
  tenantId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const utils = await getWorkerUtils();
  await utils.addJob(kind, {
    jobId,
    tenantId,
    ...payload,
  });
}

// SPEC-008 §3 — Task handlers registry
type TaskHandler = (payload: Record<string, unknown>, helpers: GraphileHelpers) => Promise<void>;

type GraphileHelpers = {
  logger: { info: (msg: string) => void; error: (msg: string) => void };
  job: { id: string; attempts: number };
};

const taskHandlers: Record<string, TaskHandler> = {
  document_process: async (payload, helpers) => {
    const { processDocument } = await import("../modules/documents/worker");
    await processDocument(
      {
        jobId: String(payload.jobId),
        documentId: String(payload.documentId),
        storageKey: String(payload.storageKey),
        mimeType: payload.mimeType as string | undefined,
        originalFilename: String(payload.originalFilename),
        tenantId: String(payload.tenantId),
      },
      helpers.logger,
    );
  },
  uyap_portal_assist: async (payload, helpers) => {
    helpers.logger.info(`uyap_portal_assist: ${JSON.stringify(payload)}`);
  },
  uyap_document_send: async (payload, helpers) => {
    helpers.logger.info(`uyap_document_send: ${JSON.stringify(payload)}`);
  },
  uyap_query: async (payload, helpers) => {
    helpers.logger.info(`uyap_query: ${JSON.stringify(payload)}`);
  },
  uets_ingest: async (payload, helpers) => {
    helpers.logger.info(`uets_ingest: ${JSON.stringify(payload)}`);
  },
  ai_run: async (payload, helpers) => {
    helpers.logger.info(`ai_run: ${JSON.stringify(payload)}`);
  },
  transcribe: async (payload, helpers) => {
    const { processTranscription } = await import("../modules/transcription/worker");
    await processTranscription(
      {
        documentId: String(payload.documentId),
        storageKey: String(payload.storageKey),
        originalFilename: String(payload.originalFilename),
        tenantId: String(payload.tenantId),
        matterId: String(payload.matterId),
        uploadedByUserId: payload.uploadedByUserId as string | undefined,
      },
      helpers.logger,
    );
  },
  export: async (payload, helpers) => {
    if (payload.type === "import") {
      const { processImportJob } = await import("../modules/import/crud");
      await processImportJob(
        {
          tenantId: String(payload.tenantId),
          userId: String(payload.userId),
        },
        String(payload.jobId),
        {
          entity: payload.entity as "client" | "matter" | "party" | "deadline",
          csvData: String(payload.csvData),
          columnMapping: (payload.columnMapping ?? {}) as Record<string, string>,
          idempotencyKey: String(payload.idempotencyKey ?? payload.jobId),
          previewToken: String(payload.previewToken),
        },
      );
      return;
    }
    helpers.logger.info(`export: ${JSON.stringify(payload)}`);
  },
  backup: async (payload, helpers) => {
    const { backupTask } = await import("../workers/backup");
    const result = await backupTask({
      jobId: String(payload.jobId),
      tenantId: String(payload.tenantId),
    });
    if (!result.success) throw new Error(result.detail);
    helpers.logger.info(result.detail);
  },
  tenant_export: async (payload, helpers) => {
    const { tenantExportTask } = await import("../workers/compliance");
    const result = await tenantExportTask({
      jobId: String(payload.jobId),
      tenantId: String(payload.tenantId),
    });
    if (!result.success) throw new Error(result.detail);
    helpers.logger.info(result.detail);
  },
  tenant_shred: async (payload, helpers) => {
    const { tenantShredTask } = await import("../workers/compliance");
    const result = await tenantShredTask({
      jobId: String(payload.jobId),
      tenantId: String(payload.tenantId),
    });
    if (!result.success) throw new Error(result.detail);
    helpers.logger.info(result.detail);
  },
  retention_sweep: async (payload, helpers) => {
    const { retentionSweepTask } = await import("../workers/compliance");
    const result = await retentionSweepTask({
      jobId: String(payload.jobId),
      tenantId: String(payload.tenantId),
    });
    if (!result.success) throw new Error(result.detail);
    helpers.logger.info(result.detail);
  },
};

// SPEC-008 §3 — System-level task handlers (no tenant context, no job row)
// These bypass wrapHandler since they operate on global reference data.
const systemTaskHandlers: Record<string, TaskHandler> = {
  holiday_sync: async (_payload, helpers) => {
    const { syncHolidays } = await import("../modules/deadlines/holiday-sync");
    const result = await syncHolidays();
    helpers.logger.info(
      `holiday_sync complete: fetched=${result.fetched} inserted=${result.inserted} skipped=${result.skipped}`,
    );
  },
};

// SPEC-008 §4 — Worker wraps each handler with tenant context + lifecycle management
function wrapHandler(handler: TaskHandler): TaskHandler {
  return async (payload, helpers) => {
    const tenantId = payload.tenantId as string;
    const jobId = payload.jobId as string;

    if (!tenantId) {
      throw new Error(`Job ${jobId} has no tenantId in payload`);
    }

    // Check current job state
    const [jobRow] = await withTenantContext(tenantId, async (tx) => {
      return tx.select().from(schema.job).where(eq(schema.job.id, jobId)).limit(1);
    });

    if (!jobRow) {
      throw new Error(`Job ${jobId} not found`);
    }

    // SPEC-008 §9 — Skip cancelled jobs
    if (jobRow.status === "cancelled") {
      helpers.logger.info(`Job ${jobId} was cancelled, skipping`);
      return;
    }

    // SPEC-008 §10.3 — Confirmation gate
    if (jobRow.requiresUserConfirmation && !jobRow.confirmedByUserId) {
      helpers.logger.info(`Job ${jobId} requires user confirmation, skipping`);
      return;
    }

    // Update job status to running
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({
          status: "running",
          startedAt: new Date(),
          lastHeartbeatAt: new Date(),
          attempts: jobRow.attempts + 1,
        })
        .where(eq(schema.job.id, jobId));
    });

    await emitJobEvent(
      tenantId,
      jobId,
      jobRow.kind,
      "running",
      jobRow.createdByUserId ?? undefined,
    );

    try {
      await withTenantContext(tenantId, async () => {
        await handler(payload, helpers);
      });

      await withTenantContext(tenantId, async (tx) => {
        await tx
          .update(schema.job)
          .set({ status: "succeeded", finishedAt: new Date() })
          .where(eq(schema.job.id, jobId));
      });

      await emitJobEvent(
        tenantId,
        jobId,
        jobRow.kind,
        "succeeded",
        jobRow.createdByUserId ?? undefined,
      );
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      const config = getKindConfig(jobRow.kind);
      const currentAttempts = jobRow.attempts + 1;
      const isDeadLetter = currentAttempts >= config.maxAttempts;

      await withTenantContext(tenantId, async (tx) => {
        await tx
          .update(schema.job)
          .set({
            status: isDeadLetter ? "failed" : "queued",
            error: errorMsg,
            deadLetter: isDeadLetter,
            finishedAt: isDeadLetter ? new Date() : null,
          })
          .where(eq(schema.job.id, jobId));
      });

      await emitJobEvent(
        tenantId,
        jobId,
        jobRow.kind,
        isDeadLetter ? "failed" : "queued",
        jobRow.createdByUserId ?? undefined,
      );

      throw err;
    }
  };
}

// SPEC-008 §7 — Stuck-job reaper: requeue running jobs past their lease timeout
export async function reapStuckJobs(): Promise<number> {
  const now = new Date();
  let reaped = 0;

  for (const [kind, config] of Object.entries(kindConfigs)) {
    const leaseMs = config.leaseTimeoutMs ?? defaultConfig.leaseTimeoutMs ?? 5 * 60 * 1000;
    const cutoff = new Date(now.getTime() - leaseMs);

    const stuckJobs = await withTenantContext(
      "00000000-0000-0000-0000-000000000000",
      async (tx) => {
        return tx
          .select({ id: schema.job.id, tenantId: schema.job.tenantId })
          .from(schema.job)
          .where(
            and(
              eq(schema.job.status, "running"),
              eq(schema.job.kind, kind as JobKind),
              lte(schema.job.lastHeartbeatAt, cutoff),
            ),
          )
          .limit(50);
      },
    ).catch(() => []);

    for (const job of stuckJobs) {
      await withTenantContext(job.tenantId, async (tx) => {
        await tx
          .update(schema.job)
          .set({ status: "queued", error: "Job timed out (stuck-job reaper)" })
          .where(eq(schema.job.id, job.id));
      });
      reaped++;
    }
  }

  if (reaped > 0) {
    console.log(`[queue] reaped ${reaped} stuck jobs`);
  }

  return reaped;
}

// SPEC-008 §10.4 — Outbox sweeper: re-dispatch queued jobs that failed Graphile enqueue
export async function sweepOutbox(): Promise<number> {
  const utils = await getWorkerUtils();
  const now = new Date();
  const cutoff = new Date(now.getTime() - 60 * 1000);

  const stuckJobs = await withTenantContext("00000000-0000-0000-0000-000000000000", async (tx) => {
    return tx
      .select({
        id: schema.job.id,
        tenantId: schema.job.tenantId,
        kind: schema.job.kind,
        payload: schema.job.payload,
      })
      .from(schema.job)
      .where(and(eq(schema.job.status, "queued"), lte(schema.job.createdAt, cutoff)))
      .limit(50);
  }).catch(() => []);

  let redispatched = 0;
  for (const job of stuckJobs) {
    try {
      await utils.addJob(job.kind, {
        jobId: job.id,
        tenantId: job.tenantId,
        ...(job.payload as Record<string, unknown>),
      });
      redispatched++;
    } catch (err) {
      console.error(`[queue] failed to re-dispatch job ${job.id}:`, err);
    }
  }

  if (redispatched > 0) {
    console.log(`[queue] re-dispatched ${redispatched} outbox jobs`);
  }

  return redispatched;
}

// SPEC-008 §9 — Cancel a job (cooperative; handler checks at safe points)
export async function cancelJob(tenantId: string, jobId: string): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.job)
      .set({ status: "cancelled", cancelledAt: new Date() })
      .where(and(eq(schema.job.id, jobId), eq(schema.job.tenantId, tenantId)))
      .returning({ id: schema.job.id });

    if (!row) {
      throw new Error("Job not found");
    }
  });
}

// SPEC-008 §10.3 — Confirm a job (user confirmation gate)
export async function confirmJob(tenantId: string, jobId: string, userId: string): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.job)
      .set({
        status: "queued",
        confirmedByUserId: userId,
        confirmedAt: new Date(),
      })
      .where(
        and(
          eq(schema.job.id, jobId),
          eq(schema.job.tenantId, tenantId),
          eq(schema.job.status, "awaiting_user"),
        ),
      )
      .returning({ id: schema.job.id, kind: schema.job.kind, payload: schema.job.payload });

    if (!row) {
      throw new Error("Job not found or not awaiting confirmation");
    }

    // Dispatch to Graphile now that it's confirmed
    const utils = await getWorkerUtils();
    await utils.addJob(row.kind, {
      jobId: row.id,
      tenantId,
      ...(row.payload as Record<string, unknown>),
    });
  });
}

// SPEC-008 §7 — Heartbeat: handlers call this periodically to extend their lease
export async function heartbeat(tenantId: string, jobId: string): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    await tx
      .update(schema.job)
      .set({ lastHeartbeatAt: new Date() })
      .where(eq(schema.job.id, jobId));
  });
}

// Build wrapped task list for Graphile Worker
function buildTaskList(): TaskList {
  const wrapped: Record<string, TaskHandler> = {};
  for (const [kind, handler] of Object.entries(taskHandlers)) {
    wrapped[kind] = wrapHandler(handler);
  }
  // System-level handlers are not wrapped (no tenant context, no job row)
  for (const [kind, handler] of Object.entries(systemTaskHandlers)) {
    wrapped[kind] = handler;
  }
  return wrapped as unknown as TaskList;
}

export { buildTaskList };
