// SPEC-014 §10 — Template CRUD APIs
// 7 RPC methods: list, get, create, update, clone, render, export
// System templates (tenant_id=null) are read-only for tenants.
// Tenant templates are scoped by RLS.

import type {
  TemplateCloneRequest,
  TemplateCloneResponse,
  TemplateCreateRequest,
  TemplateCreateResponse,
  TemplateExportRequest,
  TemplateExportResponse,
  TemplateGetRequest,
  TemplateGetResponse,
  TemplateItem,
  TemplateListRequest,
  TemplateListResponse,
  TemplateRenderRequest,
  TemplateRenderResponse,
  TemplateUpdateRequest,
  TemplateUpdateResponse,
} from "@hukukai/contracts";
import { validateTemplateActivationGate } from "@hukukai/contracts";
import { and, desc, eq, sql } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { enqueue } from "../../queue";
import { bindTemplate, type TemplateVariable } from "../ai/template-render";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

type TemplateRow = typeof schema.documentTemplate.$inferSelect;

const _MAX_LIMIT = 100;
const DEFAULT_LIMIT = 25;

function notFound(resource: string): ApiErrorException {
  return new ApiErrorException(ErrorCodes.NOT_FOUND, `${resource} not found`, undefined, 404);
}

function validation(message: string, fields?: string[]): ApiErrorException {
  return new ApiErrorException(ErrorCodes.VALIDATION_ERROR, message, { fields }, 422);
}

function coerceReviewedAt(value: string | undefined, fallback: Date | null): Date | null {
  if (value) return new Date(value);
  return fallback;
}

function rowToItem(row: TemplateRow): TemplateItem {
  return {
    id: row.id,
    tenantId: row.tenantId,
    name: row.name,
    category: row.category,
    body: row.body,
    variables: row.variables as Record<string, unknown>,
    jurisdiction: row.jurisdiction ?? undefined,
    version: row.version,
    isActive: row.isActive,
    lawyerReviewed: row.lawyerReviewed,
    riskLevel: row.riskLevel,
    schema: (row.schema as Record<string, unknown>) ?? undefined,
    status: row.status,
    reviewingLawyer: (row.reviewingLawyer as Record<string, unknown>) ?? undefined,
    reviewedAt: row.reviewedAt?.toISOString() ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// --- list ---

export async function listTemplates(
  actor: ActorContext,
  input: TemplateListRequest,
): Promise<TemplateListResponse> {
  const limit = input.limit ?? DEFAULT_LIMIT;
  const category = input.category;
  const isActive = input.isActive;

  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [
      // System templates (tenant_id IS NULL) OR tenant's own templates
      sql`${schema.documentTemplate.tenantId} IS NULL OR ${schema.documentTemplate.tenantId} = current_setting('app.current_tenant')::uuid`,
      category ? eq(schema.documentTemplate.category, category) : undefined,
      isActive !== undefined ? eq(schema.documentTemplate.isActive, isActive) : undefined,
      input.status ? eq(schema.documentTemplate.status, input.status) : undefined,
      input.riskLevel ? eq(schema.documentTemplate.riskLevel, input.riskLevel) : undefined,
    ].filter(Boolean);

    const rows = await tx
      .select()
      .from(schema.documentTemplate)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(schema.documentTemplate.createdAt))
      .limit(limit);

    return {
      items: rows.map(rowToItem),
      nextCursor: null,
      total: rows.length,
    };
  });
}

// --- get ---

export async function getTemplate(
  actor: ActorContext,
  input: TemplateGetRequest,
): Promise<TemplateGetResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .select()
      .from(schema.documentTemplate)
      .where(eq(schema.documentTemplate.id, input.id))
      .limit(1);

    if (!row) throw notFound("Template");

    // RLS ensures tenant can only see system + own templates
    return rowToItem(row);
  });
}

// --- create ---

export async function createTemplate(
  actor: ActorContext,
  input: TemplateCreateRequest,
): Promise<TemplateCreateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [row] = await tx
      .insert(schema.documentTemplate)
      .values({
        tenantId: sql`current_setting('app.current_tenant')::uuid`,
        name: input.name,
        category: input.category,
        body: input.body,
        variables: input.variables ?? {},
        jurisdiction: input.jurisdiction ?? null,
        version: 1,
        isActive: true,
        lawyerReviewed: false,
        riskLevel: input.riskLevel ?? "high",
        schema: input.schema ?? {},
        status: "draft_internal",
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "template.create",
      resourceType: "document_template",
      resourceId: row.id,
      metadata: { name: input.name, category: input.category },
    });

    return rowToItem(row);
  });
}

// --- update (creates new version) ---

export async function updateTemplate(
  actor: ActorContext,
  input: TemplateUpdateRequest,
): Promise<TemplateUpdateResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    // Fetch existing template (must be tenant-owned, not system)
    const [existing] = await tx
      .select()
      .from(schema.documentTemplate)
      .where(eq(schema.documentTemplate.id, input.id))
      .limit(1);

    if (!existing) throw notFound("Template");
    if (existing.tenantId === null) {
      throw validation(
        "System templates cannot be modified. Use template.clone to create a tenant copy.",
      );
    }

    const nextStatus = input.status ?? existing.status;
    const reviewStatusRequested = nextStatus === "lawyer_reviewed" || nextStatus === "active";
    const nextLawyerReviewed =
      input.lawyerReviewed ?? (existing.lawyerReviewed || reviewStatusRequested);
    const nextReviewingLawyer = input.reviewingLawyer ?? existing.reviewingLawyer;
    const gateErrors = validateTemplateActivationGate({
      name: input.name ?? existing.name,
      tenantId: existing.tenantId,
      status: nextStatus,
      lawyerReviewed: nextLawyerReviewed,
      reviewingLawyer: nextReviewingLawyer as Record<string, unknown> | null,
    });
    if (gateErrors.length > 0) {
      throw validation("Template legal activation gate failed", gateErrors);
    }

    // Deactivate old version
    await tx
      .update(schema.documentTemplate)
      .set({ isActive: false, updatedAt: new Date() })
      .where(eq(schema.documentTemplate.id, input.id));

    // Insert new version
    const [row] = await tx
      .insert(schema.documentTemplate)
      .values({
        tenantId: sql`current_setting('app.current_tenant')::uuid`,
        name: input.name ?? existing.name,
        category: input.category ?? existing.category,
        body: input.body ?? existing.body,
        variables: input.variables ?? existing.variables,
        jurisdiction: input.jurisdiction ?? existing.jurisdiction,
        version: existing.version + 1,
        isActive: input.isActive ?? true,
        lawyerReviewed: nextLawyerReviewed,
        riskLevel: input.riskLevel ?? existing.riskLevel,
        schema: input.schema ?? existing.schema,
        status: nextStatus,
        reviewingLawyer: nextReviewingLawyer,
        reviewedAt: coerceReviewedAt(input.reviewedAt, existing.reviewedAt),
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "template.update",
      resourceType: "document_template",
      resourceId: row.id,
      metadata: { previousId: input.id, version: row.version },
    });

    return rowToItem(row);
  });
}

// --- clone (system template → tenant copy) ---

export async function cloneTemplate(
  actor: ActorContext,
  input: TemplateCloneRequest,
): Promise<TemplateCloneResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [source] = await tx
      .select()
      .from(schema.documentTemplate)
      .where(eq(schema.documentTemplate.id, input.sourceId))
      .limit(1);

    if (!source) throw notFound("Template");

    const [row] = await tx
      .insert(schema.documentTemplate)
      .values({
        tenantId: sql`current_setting('app.current_tenant')::uuid`,
        name: input.name,
        category: source.category,
        body: source.body,
        variables: source.variables,
        jurisdiction: source.jurisdiction,
        version: 1,
        isActive: true,
        lawyerReviewed: false, // Clone starts as unreviewed
        riskLevel: source.riskLevel,
        schema: source.schema,
        status: "draft_internal", // Clone resets to draft
        reviewingLawyer: null,
        reviewedAt: null,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "template.clone",
      resourceType: "document_template",
      resourceId: row.id,
      metadata: { sourceId: input.sourceId, sourceName: source.name },
    });

    return rowToItem(row);
  });
}

// --- render (bind variables) ---

export async function renderTemplate(
  actor: ActorContext,
  input: TemplateRenderRequest,
): Promise<TemplateRenderResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [template] = await tx
      .select()
      .from(schema.documentTemplate)
      .where(eq(schema.documentTemplate.id, input.templateId))
      .limit(1);

    if (!template) throw notFound("Template");

    const variables = (template.variables as TemplateVariable[]) ?? [];
    const bindings = input.bindings ?? {};

    const result = bindTemplate(template.body, variables, bindings);

    return {
      filled: result.filled,
      missing: result.missing,
      aiSections: result.aiSections,
    };
  });
}

// --- export (enqueue async job) ---

export async function exportTemplate(
  actor: ActorContext,
  input: TemplateExportRequest,
): Promise<TemplateExportResponse> {
  // Verify template exists
  await withTenantContext(actor.tenantId, async (tx) => {
    const [template] = await tx
      .select()
      .from(schema.documentTemplate)
      .where(eq(schema.documentTemplate.id, input.templateId))
      .limit(1);

    if (!template) throw notFound("Template");
  });

  // Enqueue export job
  const jobId = await enqueue({
    kind: "export",
    payload: {
      templateId: input.templateId,
      format: input.format,
      matterId: input.matterId,
      bindings: input.bindings ?? {},
    },
    tenantId: actor.tenantId,
  });

  return { jobId, status: "queued" };
}
