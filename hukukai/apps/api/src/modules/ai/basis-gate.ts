// SPEC-004 §6b — KVKK processing / transfer-basis gate
// Before any external private-data call, validate a processing_basis_record exists and is valid.

import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { schema, type Tx, withTenantContext } from "../../db";

export type BasisResult =
  | { ok: true; basisId: string; consentId?: string }
  | { ok: false; reason: string; fallback: "local" | "refuse" };

export type CheckBasisParams = {
  tenantId: string;
  purpose: string;
  processorId?: string;
  dataClass: "public" | "private";
};

// Check if a valid processing_basis_record exists for the given parameters
export async function checkBasis(params: CheckBasisParams): Promise<BasisResult> {
  // Public data doesn't need a processing basis
  if (params.dataClass === "public") {
    return { ok: true, basisId: "" };
  }

  return withTenantContext(params.tenantId, async (tx) => {
    return checkBasisInTx(tx, params);
  });
}

export async function checkBasisInTx(tx: Tx, params: CheckBasisParams): Promise<BasisResult> {
  // Public data doesn't need a processing basis
  if (params.dataClass === "public") {
    return { ok: true, basisId: "" };
  }

  const conditions = [
    eq(schema.processingBasisRecord.tenantId, sql`current_setting('app.current_tenant')::uuid`),
    eq(schema.processingBasisRecord.purpose, params.purpose),
    isNull(schema.processingBasisRecord.revokedAt),
    or(
      isNull(schema.processingBasisRecord.validUntil),
      sql`${schema.processingBasisRecord.validUntil} > now()`,
    ),
  ];

  if (params.processorId) {
    conditions.push(eq(schema.processingBasisRecord.processorId, params.processorId));
  }

  const records = await tx
    .select()
    .from(schema.processingBasisRecord)
    .where(and(...conditions))
    .orderBy(desc(schema.processingBasisRecord.validFrom))
    .limit(1);

  if (records.length === 0) {
    return {
      ok: false,
      reason: `No valid processing_basis_record for purpose="${params.purpose}"`,
      fallback: "refuse",
    };
  }

  const basis = records[0];

  // If legal_basis requires consent (explicit_consent or special_category_explicit_consent),
  // validate consent_record is granted and not revoked
  if (
    basis.legalBasis === "explicit_consent" ||
    basis.legalBasis === "special_category_explicit_consent"
  ) {
    if (!basis.consentId) {
      return {
        ok: false,
        reason: "Processing basis requires explicit consent but no consent_record linked",
        fallback: "refuse",
      };
    }

    const consent = await tx
      .select()
      .from(schema.consentRecord)
      .where(
        and(
          eq(schema.consentRecord.id, basis.consentId),
          eq(schema.consentRecord.granted, true),
          isNull(schema.consentRecord.revokedAt),
        ),
      )
      .limit(1);

    if (consent.length === 0) {
      return {
        ok: false,
        reason: "Linked consent_record is revoked or not granted",
        fallback: "refuse",
      };
    }

    return { ok: true, basisId: basis.id, consentId: basis.consentId };
  }

  return { ok: true, basisId: basis.id };
}
