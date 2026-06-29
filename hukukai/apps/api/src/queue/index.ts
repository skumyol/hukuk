import type { JobKind } from "@hukukai/domain";
import { eq } from "drizzle-orm";
import { makeWorkerUtils, type TaskList } from "graphile-worker";
import { schema, type Tx, withTenantContext } from "../db";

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

async function getWorkerUtils() {
  if (!workerUtils) {
    workerUtils = await makeWorkerUtils({ connectionString });
    await workerUtils.migrate();
  }
  return workerUtils;
}

// SPEC-008 §4 — enqueue creates a `job` row (business-facing) + enqueues to Graphile
// The job row is inserted under tenant context (RLS-correct), then Graphile is
// dispatched after the transaction commits. If Graphile enqueue fails, the job
// row remains in 'queued' status and a sweeper can re-dispatch it. (SPEC-008 §10.4)
export async function enqueue(params: EnqueueParams): Promise<string> {
  const utils = await getWorkerUtils();

  // 1. Insert job row under tenant context (RLS-correct)
  const jobId = await withTenantContext(params.tenantId, async (tx) => {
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
      })
      .returning({ id: schema.job.id });

    return jobRow.id;
  });

  // 2. Enqueue to Graphile (outside the tx — Graphile uses its own tables)
  // If this fails, the job row is still in 'queued' and a sweeper can re-dispatch.
  await utils.addJob(params.kind, {
    jobId,
    tenantId: params.tenantId,
    ...params.payload,
  });

  return jobId;
}

// SPEC-008 §10.4 — enqueueInTx: insert job row in the caller's transaction (outbox atomic)
// The caller passes their existing Tx (which already has tenant context set).
// The job row commits atomically with the originating business write.
// After the transaction commits, call dispatchToGraphile(jobId, kind, tenantId, payload)
// to enqueue the Graphile task. If Graphile fails, the job row is still in 'queued'
// and a sweeper can re-dispatch it.
export async function enqueueInTx(tx: Tx, params: EnqueueParams): Promise<string> {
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
    })
    .returning({ id: schema.job.id });

  return jobRow.id;
}

// SPEC-008 §10.4 — dispatchToGraphile: enqueue to Graphile after tx commits
// Called after the business transaction has committed successfully.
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
// Each handler runs under the job's tenant context (RLS-correct)
type TaskHandler = (payload: Record<string, unknown>, helpers: GraphileHelpers) => Promise<void>;

type GraphileHelpers = {
  logger: { info: (msg: string) => void; error: (msg: string) => void };
  job: { id: string; attempts: number };
};

// Placeholder handlers — real logic in later slices
const taskHandlers: Record<string, TaskHandler> = {
  document_process: async (payload, helpers) => {
    helpers.logger.info(`document_process: ${JSON.stringify(payload)}`);
    // TODO: Slice 2 — document ingestion pipeline
  },
  uyap_portal_assist: async (payload, helpers) => {
    helpers.logger.info(`uyap_portal_assist: ${JSON.stringify(payload)}`);
    // TODO: Slice 5 — UYAP helper bridge
  },
  uyap_document_send: async (payload, helpers) => {
    helpers.logger.info(`uyap_document_send: ${JSON.stringify(payload)}`);
    // TODO: Slice 5
  },
  uyap_query: async (payload, helpers) => {
    helpers.logger.info(`uyap_query: ${JSON.stringify(payload)}`);
    // TODO: Slice 5
  },
  ai_run: async (payload, helpers) => {
    helpers.logger.info(`ai_run: ${JSON.stringify(payload)}`);
    // TODO: Slice 4 — AI workspace
  },
  transcribe: async (payload, helpers) => {
    helpers.logger.info(`transcribe: ${JSON.stringify(payload)}`);
    // TODO: Slice 6 — audio transcription (deferred)
  },
  export: async (payload, helpers) => {
    helpers.logger.info(`export: ${JSON.stringify(payload)}`);
    // TODO: later
  },
  backup: async (payload, helpers) => {
    helpers.logger.info(`backup: ${JSON.stringify(payload)}`);
    // TODO: SPEC-007 — backup/restore drill
  },
};

// SPEC-008 §4 — Worker picks jobs with SET app.current_tenant to the job's tenant
// We wrap each handler to set tenant context before running
function wrapHandler(handler: TaskHandler): TaskHandler {
  return async (payload, helpers) => {
    const tenantId = payload.tenantId as string;
    const jobId = payload.jobId as string;

    if (!tenantId) {
      throw new Error(`Job ${jobId} has no tenantId in payload`);
    }

    // Update job status to running
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({ status: "running", startedAt: new Date() })
        .where(eq(schema.job.id, jobId));
    });

    try {
      // Run the handler under tenant context
      await withTenantContext(tenantId, async () => {
        await handler(payload, helpers);
      });

      // Mark as succeeded
      await withTenantContext(tenantId, async (tx) => {
        await tx
          .update(schema.job)
          .set({ status: "succeeded", finishedAt: new Date() })
          .where(eq(schema.job.id, jobId));
      });
    } catch (err) {
      // Mark as failed (Graphile will retry per its config)
      const errorMsg = err instanceof Error ? err.message : String(err);
      await withTenantContext(tenantId, async (tx) => {
        await tx
          .update(schema.job)
          .set({
            status: "failed",
            error: errorMsg,
            finishedAt: new Date(),
            attempts:
              (await tx.select().from(schema.job).where(eq(schema.job.id, jobId)).limit(1))[0]
                ?.attempts ?? 0,
          })
          .where(eq(schema.job.id, jobId));
      });
      throw err; // Re-throw so Graphile can handle retries
    }
  };
}

// Build wrapped task list for Graphile Worker
function buildTaskList(): TaskList {
  const wrapped: Record<string, TaskHandler> = {};
  for (const [kind, handler] of Object.entries(taskHandlers)) {
    wrapped[kind] = wrapHandler(handler);
  }
  return wrapped as unknown as TaskList;
}

export { buildTaskList };
