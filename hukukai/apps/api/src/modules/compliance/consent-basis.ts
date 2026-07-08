// KVKK consent + processing basis CRUD (Mode 2 production hardening)
// consent_record: grant/revoke/list for açık rıza per scope
// processing_basis_record: create/revoke/list for lawful processing basis

import { and, desc, eq, isNull } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import type {
  ConsentGrantRequest,
  ConsentGrantResponse,
  ConsentListRequest,
  ConsentListResponse,
  ConsentRecord,
  ConsentRevokeRequest,
  ConsentRevokeResponse,
  ProcessingBasisCreateRequest,
  ProcessingBasisCreateResponse,
  ProcessingBasisListRequest,
  ProcessingBasisListResponse,
  ProcessingBasisRecord,
  ProcessingBasisRevokeRequest,
  ProcessingBasisRevokeResponse,
} from "@hukukai/contracts";

type ActorContext = {
  tenantId: string;
  userId: string;
};

// --- Consent ---

function toConsentItem(r: typeof schema.consentRecord.$inferSelect): ConsentRecord {
  return {
    id: r.id,
    tenantId: r.tenantId,
    subjectClientId: r.subjectClientId,
    scope: r.scope as ConsentRecord["scope"],
    granted: r.granted,
    grantedByUserId: r.grantedByUserId,
    grantedAt: r.grantedAt.toISOString(),
    revokedAt: r.revokedAt?.toISOString() ?? null,
    textRef: r.textRef,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listConsents(
  actor: ActorContext,
  input: ConsentListRequest,
): Promise<ConsentListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [eq(schema.consentRecord.tenantId, actor.tenantId)];

    if (input.subjectClientId) {
      conditions.push(eq(schema.consentRecord.subjectClientId, input.subjectClientId));
    }
    if (input.scope) {
      conditions.push(eq(schema.consentRecord.scope, input.scope as never));
    }
    if (input.granted !== undefined) {
      conditions.push(eq(schema.consentRecord.granted, input.granted));
    }
    if (!input.includeRevoked) {
      conditions.push(isNull(schema.consentRecord.revokedAt));
    }

    const rows = await tx
      .select()
      .from(schema.consentRecord)
      .where(and(...conditions))
      .orderBy(desc(schema.consentRecord.grantedAt));

    return { items: rows.map(toConsentItem) };
  });
}

export async function grantConsent(
  actor: ActorContext,
  input: ConsentGrantRequest,
): Promise<ConsentGrantResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(schema.consentRecord)
      .values({
        tenantId: actor.tenantId,
        subjectClientId: input.subjectClientId ?? null,
        scope: input.scope as never,
        granted: true,
        grantedByUserId: actor.userId,
        textRef: input.textRef ?? null,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "consent.grant",
      resourceType: "consent_record",
      resourceId: row.id,
      metadata: { scope: input.scope, subjectClientId: input.subjectClientId },
    });

    return toConsentItem(row);
  });
}

export async function revokeConsent(
  actor: ActorContext,
  input: ConsentRevokeRequest,
): Promise<ConsentRevokeResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.consentRecord)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(schema.consentRecord.id, input.id),
          eq(schema.consentRecord.tenantId, actor.tenantId),
          isNull(schema.consentRecord.revokedAt),
        ),
      )
      .returning();

    if (!row) {
      throw new ApiErrorException(
        ErrorCodes.NOT_FOUND,
        "Consent record not found, not owned by tenant, or already revoked",
        undefined,
        404,
      );
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "consent.revoke",
      resourceType: "consent_record",
      resourceId: row.id,
      metadata: { scope: row.scope },
    });

    return toConsentItem(row);
  });
}

// --- Processing basis ---

function toBasisItem(r: typeof schema.processingBasisRecord.$inferSelect): ProcessingBasisRecord {
  return {
    id: r.id,
    tenantId: r.tenantId,
    subjectClientId: r.subjectClientId,
    purpose: r.purpose,
    processorId: r.processorId,
    legalBasis: r.legalBasis as ProcessingBasisRecord["legalBasis"],
    transferBasis: r.transferBasis as ProcessingBasisRecord["transferBasis"],
    dataRegion: r.dataRegion,
    policyVersion: r.policyVersion,
    consentId: r.consentId,
    validFrom: r.validFrom.toISOString(),
    validUntil: r.validUntil?.toISOString() ?? null,
    revokedAt: r.revokedAt?.toISOString() ?? null,
    notes: r.notes,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listProcessingBasis(
  actor: ActorContext,
  input: ProcessingBasisListRequest,
): Promise<ProcessingBasisListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [eq(schema.processingBasisRecord.tenantId, actor.tenantId)];

    if (input.purpose) {
      conditions.push(eq(schema.processingBasisRecord.purpose, input.purpose));
    }
    if (input.subjectClientId) {
      conditions.push(eq(schema.processingBasisRecord.subjectClientId, input.subjectClientId));
    }
    if (input.processorId) {
      conditions.push(eq(schema.processingBasisRecord.processorId, input.processorId));
    }
    if (!input.includeRevoked) {
      conditions.push(isNull(schema.processingBasisRecord.revokedAt));
    }

    const rows = await tx
      .select()
      .from(schema.processingBasisRecord)
      .where(and(...conditions))
      .orderBy(desc(schema.processingBasisRecord.validFrom));

    return { items: rows.map(toBasisItem) };
  });
}

export async function createProcessingBasis(
  actor: ActorContext,
  input: ProcessingBasisCreateRequest,
): Promise<ProcessingBasisCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(schema.processingBasisRecord)
      .values({
        tenantId: actor.tenantId,
        subjectClientId: input.subjectClientId ?? null,
        purpose: input.purpose,
        processorId: input.processorId ?? null,
        legalBasis: input.legalBasis as never,
        transferBasis: input.transferBasis as never,
        dataRegion: input.dataRegion ?? null,
        policyVersion: input.policyVersion,
        consentId: input.consentId ?? null,
        validUntil: input.validUntil ? new Date(input.validUntil) : null,
        notes: input.notes ?? null,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "processing_basis.create",
      resourceType: "processing_basis_record",
      resourceId: row.id,
      metadata: {
        purpose: input.purpose,
        legalBasis: input.legalBasis,
        transferBasis: input.transferBasis,
        processorId: input.processorId,
      },
    });

    return toBasisItem(row);
  });
}

export async function revokeProcessingBasis(
  actor: ActorContext,
  input: ProcessingBasisRevokeRequest,
): Promise<ProcessingBasisRevokeResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .update(schema.processingBasisRecord)
      .set({ revokedAt: new Date(), updatedAt: new Date() })
      .where(
        and(
          eq(schema.processingBasisRecord.id, input.id),
          eq(schema.processingBasisRecord.tenantId, actor.tenantId),
          isNull(schema.processingBasisRecord.revokedAt),
        ),
      )
      .returning();

    if (!row) {
      throw new ApiErrorException(
        ErrorCodes.NOT_FOUND,
        "Processing basis record not found, not owned by tenant, or already revoked",
        undefined,
        404,
      );
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "processing_basis.revoke",
      resourceType: "processing_basis_record",
      resourceId: row.id,
      metadata: { purpose: row.purpose },
    });

    return toBasisItem(row);
  });
}
