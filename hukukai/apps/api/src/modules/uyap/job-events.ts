import type { BridgeEvent, HelperJobEventResponse } from "@hukukai/contracts";
import { eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { validateSession } from "./pairing";
import { writeAuditEvent } from "../audit/writer";

// SPEC-003 §9 — Job event receiver
// The helper reports events here; the API validates session + job ownership
// and writes the audit event. The helper is never an audit authority.

export async function handleJobEvent(
  jobId: string,
  sessionKey: string,
  event: BridgeEvent,
): Promise<HelperJobEventResponse> {
  const session = validateSession(sessionKey);
  if (!session) {
    return { accepted: false };
  }

  const { tenantId, userId } = session;

  // Verify job belongs to this tenant
  const jobRow = await withTenantContext(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.job)
      .where(eq(schema.job.id, jobId))
      .limit(1);
    return row;
  });

  if (!jobRow) {
    return { accepted: false };
  }

  if (event.type === "result" && jobRow.requiresUserConfirmation && !jobRow.confirmedByUserId) {
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({
          status: "awaiting_user",
          error: "Confirmation-required helper result rejected because the job is not confirmed",
        })
        .where(eq(schema.job.id, jobId));

      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: "uyap.job_result_rejected_unconfirmed",
        resourceType: "job",
        resourceId: jobId,
        metadata: { event: event.type },
      });
    });
    return { accepted: false };
  }

  // Update job status based on event type
  if (event.type === "result") {
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({ status: "succeeded", finishedAt: new Date() })
        .where(eq(schema.job.id, jobId));

      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: "uyap.job_succeeded",
        resourceType: "job",
        resourceId: jobId,
        metadata: { event: event.type, artifacts: event.artifacts },
      });
    });
  } else if (event.type === "error") {
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({
          status: event.retryable ? "queued" : "failed",
          error: event.reason,
          finishedAt: event.retryable ? null : new Date(),
        })
        .where(eq(schema.job.id, jobId));

      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: "uyap.job_failed",
        resourceType: "job",
        resourceId: jobId,
        metadata: { code: event.code, reason: event.reason, retryable: event.retryable },
      });
    });
  } else if (event.type === "needs_confirmation") {
    await withTenantContext(tenantId, async (tx) => {
      await tx
        .update(schema.job)
        .set({ status: "awaiting_user" })
        .where(eq(schema.job.id, jobId));

      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: "uyap.job_needs_confirmation",
        resourceType: "job",
        resourceId: jobId,
        metadata: { summary: event.summary },
      });
    });
  } else {
    // ack / progress — audit only, no status change
    await withTenantContext(tenantId, async (tx) => {
      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: `uyap.job_${event.type}`,
        resourceType: "job",
        resourceId: jobId,
        metadata: { event: event.type },
      });
    });
  }

  return { accepted: true };
}
