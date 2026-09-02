// L5 — Processor registry CRUD + subprocessor chain + transfer register
// launch-blocker L5

import type {
  ProcessorCreateRequest,
  ProcessorCreateResponse,
  ProcessorListResponse,
  ProcessorRegistryItem,
  ProcessorUpdateRequest,
  ProcessorUpdateResponse,
  Subprocessor,
} from "@hukukai/contracts";
import { and, eq, isNull, or } from "drizzle-orm";
import { schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";

type ActorContext = {
  tenantId: string;
  userId: string;
};

function toItem(r: typeof schema.processorRegistry.$inferSelect): ProcessorRegistryItem {
  return {
    id: r.id,
    tenantId: r.tenantId,
    name: r.name,
    serviceKind: r.serviceKind,
    role: r.role,
    country: r.country,
    region: r.region,
    dpaRef: r.dpaRef,
    transferBasis: r.transferBasis,
    standardContractType: r.standardContractType,
    standardContractRef: r.standardContractRef,
    subprocessorChain: (r.subprocessorChain as Subprocessor[]) ?? [],
    isActive: r.isActive,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

export async function listProcessors(
  actor: ActorContext,
  includeInactive?: boolean,
): Promise<ProcessorListResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const conditions = [
      or(
        eq(schema.processorRegistry.tenantId, actor.tenantId),
        isNull(schema.processorRegistry.tenantId),
      ),
    ];

    if (!includeInactive) {
      conditions.push(eq(schema.processorRegistry.isActive, true));
    }

    const rows = await tx
      .select()
      .from(schema.processorRegistry)
      .where(and(...conditions))
      .orderBy(schema.processorRegistry.name);

    return { items: rows.map(toItem) };
  });
}

export async function createProcessor(
  actor: ActorContext,
  input: ProcessorCreateRequest,
): Promise<ProcessorCreateResponse> {
  const [row] = await withTenantContext(actor.tenantId, async (tx) => {
    const [r] = await tx
      .insert(schema.processorRegistry)
      .values({
        tenantId: actor.tenantId,
        name: input.name,
        serviceKind: input.serviceKind,
        role: input.role,
        country: input.country ?? null,
        region: input.region ?? null,
        dpaRef: input.dpaRef ?? null,
        transferBasis: input.transferBasis as never,
        standardContractType: input.standardContractType ?? null,
        standardContractRef: input.standardContractRef ?? null,
        subprocessorChain: input.subprocessorChain ?? [],
        isActive: true,
      })
      .returning();

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "processor.create",
      resourceType: "processor_registry",
      resourceId: r.id,
      metadata: {
        name: input.name,
        serviceKind: input.serviceKind,
        transferBasis: input.transferBasis,
      },
    });

    return [r];
  });

  return toItem(row);
}

export async function updateProcessor(
  actor: ActorContext,
  input: ProcessorUpdateRequest,
): Promise<ProcessorUpdateResponse> {
  const [row] = await withTenantContext(actor.tenantId, async (tx) => {
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (input.name !== undefined) updates.name = input.name;
    if (input.serviceKind !== undefined) updates.serviceKind = input.serviceKind;
    if (input.role !== undefined) updates.role = input.role;
    if (input.country !== undefined) updates.country = input.country;
    if (input.region !== undefined) updates.region = input.region;
    if (input.dpaRef !== undefined) updates.dpaRef = input.dpaRef;
    if (input.transferBasis !== undefined) updates.transferBasis = input.transferBasis;
    if (input.standardContractType !== undefined)
      updates.standardContractType = input.standardContractType;
    if (input.standardContractRef !== undefined)
      updates.standardContractRef = input.standardContractRef;
    if (input.subprocessorChain !== undefined) updates.subprocessorChain = input.subprocessorChain;
    if (input.isActive !== undefined) updates.isActive = input.isActive;

    const [r] = await tx
      .update(schema.processorRegistry)
      .set(updates)
      .where(
        and(
          eq(schema.processorRegistry.id, input.id),
          eq(schema.processorRegistry.tenantId, actor.tenantId),
        ),
      )
      .returning();

    if (!r) {
      throw new ApiErrorException(
        ErrorCodes.NOT_FOUND,
        "Processor not found or not owned by tenant",
        undefined,
        404,
      );
    }

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "processor.update",
      resourceType: "processor_registry",
      resourceId: r.id,
      metadata: updates,
    });

    return [r];
  });

  return toItem(row);
}
