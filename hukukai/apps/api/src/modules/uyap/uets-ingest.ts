import type { TebligatMetadata, UetsIngestRequest, UetsIngestResponse } from "@hukukai/contracts";
import { eq } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { validateSession } from "./pairing";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

// SPEC-003 §10 — UETS ingestion
// The helper fetches a tebligat from UETS, uploads the PDF to object storage,
// and calls this endpoint. The API creates:
//   1. A `needs_review` deadline (source='uets') — never auto-confirmed
//   2. A document row (source_kind='uets') if matterId is provided
//   3. A uyap_artifact linking the job to the document
//   4. An audit event for the ingestion
// The API is the audit authority — the helper is never trusted to write audit.

export async function handleUetsIngest(
  input: UetsIngestRequest,
): Promise<UetsIngestResponse> {
  const session = validateSession(input.sessionKey);
  if (!session) {
    return { accepted: false };
  }

  const { tenantId, userId } = session;

  // Verify job belongs to this tenant
  const jobRow = await withTenantContext(tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.job)
      .where(eq(schema.job.id, input.jobId))
      .limit(1);
    return row;
  });

  if (!jobRow) {
    return { accepted: false };
  }

  const tebligat = input.tebligat;
  const tebligatDate = new Date(tebligat.tebligatTarihi);

  // Create deadline + document + artifact in a single transaction
  const result = await withTenantContext(tenantId, async (tx) => {
    let deadlineId: string | undefined;
    let documentId: string | undefined;

    // 1. Create needs_review deadline if matterId is provided
    if (input.matterId) {
      const [matterRow] = await tx
        .select({ id: schema.matter.id })
        .from(schema.matter)
        .where(eq(schema.matter.id, input.matterId))
        .limit(1);

      if (matterRow) {
        const label = buildDeadlineLabel(tebligat);
        const [deadlineRow] = await tx
          .insert(schema.deadline)
          .values({
            tenantId,
            matterId: input.matterId,
            label,
            dueAt: computeDefaultDeadline(tebligatDate),
            basis: tebligat.tebligatTuru,
            source: "uets",
            confirmation: "needs_review",
            createdByUserId: userId,
          })
          .returning({ id: schema.deadline.id });

        deadlineId = deadlineRow.id;

        await writeAuditEvent(tx, {
          actorUserId: userId,
          action: "deadline.uets_ingested",
          resourceType: "deadline",
          resourceId: deadlineId,
          metadata: {
            tebligatId: tebligat.tebligatId,
            matterId: input.matterId,
            tebligatTarihi: tebligat.tebligatTarihi,
            tebligatTuru: tebligat.tebligatTuru,
            jobId: input.jobId,
          },
        });
      }
    }

    // 2. Create document row (source_kind='uets')
    if (input.matterId && tebligat.pdfStorageKey) {
      const [docRow] = await tx
        .insert(schema.document)
        .values({
          tenantId,
          matterId: input.matterId,
          sourceKind: "uets",
          originalFilename: `tebligat_${tebligat.tebligatId}.pdf`,
          mimeType: "application/pdf",
          byteSize: input.pdfByteSize,
          contentSha256: input.pdfSha256,
          storageKey: tebligat.pdfStorageKey,
          status: "needs_review",
          uploadedByUserId: userId,
        })
        .returning({ id: schema.document.id });

      documentId = docRow.id;

      // 3. Create uyap_artifact linking job → document
      await tx.insert(schema.uyapArtifact).values({
        tenantId,
        jobId: input.jobId,
        kind: "uets_tebligat",
        storageKey: tebligat.pdfStorageKey,
        documentId: docRow.id,
        meta: {
          tebligatId: tebligat.tebligatId,
          tebligatEvragiId: tebligat.tebligatEvragiId,
          tebligatTarihi: tebligat.tebligatTarihi,
          tebligatTuru: tebligat.tebligatTuru,
          gonderen: tebligat.gonderen,
          alici: tebligat.alici,
        },
      });

      await writeAuditEvent(tx, {
        actorUserId: userId,
        action: "document.uets_ingested",
        resourceType: "document",
        resourceId: docRow.id,
        metadata: {
          tebligatId: tebligat.tebligatId,
          matterId: input.matterId,
          jobId: input.jobId,
          sha256: input.pdfSha256,
        },
      });
    }

    // 4. Update job status to succeeded
    await tx
      .update(schema.job)
      .set({ status: "succeeded", finishedAt: new Date() })
      .where(eq(schema.job.id, input.jobId));

    await writeAuditEvent(tx, {
      actorUserId: userId,
      action: "uets.ingest_completed",
      resourceType: "job",
      resourceId: input.jobId,
      metadata: {
        tebligatId: tebligat.tebligatId,
        deadlineId,
        documentId,
      },
    });

    return { deadlineId, documentId };
  });

  return {
    accepted: true,
    deadlineId: result.deadlineId,
    documentId: result.documentId,
  };
}

function buildDeadlineLabel(tebligat: TebligatMetadata): string {
  const parts = [tebligat.tebligatTuru];
  if (tebligat.mahkeme) parts.push(tebligat.mahkeme);
  if (tebligat.esasNo) parts.push(`E:${tebligat.esasNo}`);
  return `UETS Tebligat — ${parts.join(" / ")}`;
}

// Default: 2 weeks from tebligat tarihi (common HMK deadline)
// The avukat will review and adjust as needed (needs_review)
function computeDefaultDeadline(tebligatDate: Date): Date {
  const d = new Date(tebligatDate);
  d.setUTCDate(d.getUTCDate() + 14);
  d.setUTCHours(23, 59, 59, 0);
  return d;
}
