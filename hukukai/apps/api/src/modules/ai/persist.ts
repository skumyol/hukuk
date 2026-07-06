// SPEC-004 §10 — AiRun provenance + persistence
// Every AI call writes full provenance + audit; invariant enforcement.

import { sql } from "drizzle-orm";
import { schema, type Tx } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import type { AiVerification } from "@hukukai/domain";

export type PersistAiRunParams = {
  matterId?: string;
  userId: string;
  mode: string;
  dataClass: "public" | "private";
  provider?: string;
  model?: string;
  region?: string;
  masked: boolean;
  processingBasisId?: string;
  consentId?: string;
  promptTokens?: number;
  completionTokens?: number;
  confidence?: string;
  status: string;
  answer?: string;
};

export async function persistAiRun(
  tx: Tx,
  params: PersistAiRunParams,
): Promise<string> {
  // Invariant: private + external ⇒ masked=true AND processing_basis_id set
  // This is enforced at the orchestrator level; we assert here as a safety net
  if (params.dataClass === "private" && params.provider && params.provider !== "stub") {
    if (!params.masked) {
      throw new Error("Invariant violation: private external call must be masked");
    }
    if (!params.processingBasisId) {
      throw new Error("Invariant violation: private external call must have processing_basis_id");
    }
  }

  // Invariant: if explicit consent is the basis, consent_id must be set
  // (checked at orchestrator level via basis-gate)

  const [row] = await tx
    .insert(schema.aiRun)
    .values({
      tenantId: sql`current_setting('app.current_tenant')::uuid`,
      matterId: params.matterId ?? null,
      userId: params.userId,
      mode: params.mode,
      dataClass: params.dataClass,
      provider: params.provider ?? null,
      model: params.model ?? null,
      region: params.region ?? null,
      masked: params.masked,
      processingBasisId: params.processingBasisId ?? null,
      consentId: params.consentId ?? null,
      promptTokens: params.promptTokens ?? null,
      completionTokens: params.completionTokens ?? null,
      confidence: params.confidence ?? null,
      status: params.status,
      answer: params.answer ?? null,
    })
    .returning({ id: schema.aiRun.id });

  const runId = row.id;

  // Write audit event
  await writeAuditEvent(tx, {
    actorUserId: params.userId,
    action: "ai.ask",
    resourceType: "ai_run",
    resourceId: runId,
    metadata: {
      mode: params.mode,
      dataClass: params.dataClass,
      provider: params.provider,
      model: params.model,
      masked: params.masked,
      confidence: params.confidence,
    },
  });

  return runId;
}

export type PersistClaimParams = {
  aiRunId: string;
  claimText: string;
  verification: AiVerification;
  reason?: string;
};

export async function persistClaims(
  tx: Tx,
  claims: PersistClaimParams[],
): Promise<void> {
  if (claims.length === 0) return;

  await tx.insert(schema.aiClaim).values(
    claims.map((c) => ({
      tenantId: sql`current_setting('app.current_tenant')::uuid`,
      aiRunId: c.aiRunId,
      claimText: c.claimText,
      verification: c.verification,
      reason: c.reason ?? null,
    })),
  );
}

export type PersistCitationParams = {
  aiRunId: string;
  documentId: string;
  chunkId?: string;
  page?: number;
  snippet?: string;
  verification: AiVerification;
};

export async function persistCitations(
  tx: Tx,
  citations: PersistCitationParams[],
): Promise<void> {
  if (citations.length === 0) return;

  await tx.insert(schema.citationSpan).values(
    citations.map((c) => ({
      tenantId: sql`current_setting('app.current_tenant')::uuid`,
      aiRunId: c.aiRunId,
      documentId: c.documentId,
      chunkId: c.chunkId ?? null,
      page: c.page ?? null,
      snippet: c.snippet ?? null,
      verification: c.verification,
    })),
  );
}
