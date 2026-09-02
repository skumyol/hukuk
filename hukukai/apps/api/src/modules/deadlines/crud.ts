import type {
  DeadlineComputeRequest,
  DeadlineComputeResponse,
  DeadlineCreateFromComputationRequest,
  DeadlineCreateFromComputationResponse,
  DeadlineOverrideRequest,
  DeadlineOverrideResponse,
  HolidayListRequest,
  HolidayListResponse,
  LegalRuleListRequest,
  LegalRuleListResponse,
} from "@hukukai/contracts";
import type { LegalDeadlineRule } from "@hukukai/domain";
import { and, eq } from "drizzle-orm";
import { db, schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { ApiErrorException, ErrorCodes } from "../shared/error-envelope";
import type { HolidayEntry } from "./date-math";
import { type ComputeAssumptions, computeDeadline } from "./engine";
import { AmbiguousRuleError, NoMatchingRuleError, selectRule } from "./rule-selection";

type ActorContext = {
  tenantId: string;
  userId: string;
};

function toLegalDeadlineRule(row: typeof schema.legalDeadlineRule.$inferSelect): LegalDeadlineRule {
  return {
    id: row.id,
    ruleKey: row.ruleKey,
    jurisdiction: row.jurisdiction,
    procedureType: row.procedureType ?? undefined,
    triggerEvent: row.triggerEvent,
    durationValue: row.durationValue,
    durationUnit: row.durationUnit,
    countingMethod: row.countingMethod,
    triggerDayIncluded: row.triggerDayIncluded,
    lastDayHolidayPolicy: row.lastDayHolidayPolicy as "roll_forward" | "no_roll",
    judicialVacationPolicy: row.judicialVacationPolicy,
    legalBasis: row.legalBasis,
    effectiveFrom: row.effectiveFrom,
    effectiveTo: row.effectiveTo ?? undefined,
    exceptions: row.exceptions as Record<string, unknown>,
    status: row.status,
    requiresLawyerReview: row.requiresLawyerReview,
    confidenceLevel: row.confidenceLevel,
    sourceRef: row.sourceRef ?? undefined,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function loadRules(jurisdiction: string, ruleKey: string): Promise<LegalDeadlineRule[]> {
  const rows = await db
    .select()
    .from(schema.legalDeadlineRule)
    .where(
      and(
        eq(
          schema.legalDeadlineRule.jurisdiction,
          jurisdiction as "HMK" | "CMK" | "IYUK" | "IIK" | "custom",
        ),
        eq(schema.legalDeadlineRule.ruleKey, ruleKey),
      ),
    );
  return rows.map(toLegalDeadlineRule);
}

async function loadHolidaysForYear(year: number): Promise<HolidayEntry[]> {
  const rows = await db
    .select()
    .from(schema.legalHolidayCalendar)
    .where(eq(schema.legalHolidayCalendar.year, year));
  return rows.map((r) => ({
    date: r.date,
    name: r.name,
    type: r.type,
  }));
}

export async function computeDeadlineAction(
  _actor: ActorContext,
  input: DeadlineComputeRequest,
): Promise<DeadlineComputeResponse> {
  const rules = await loadRules(input.jurisdiction, input.ruleKey);
  const rule = selectRule(
    rules,
    input.jurisdiction,
    input.ruleKey,
    input.triggerEvent,
    input.triggerDate,
  );

  const triggerYear = parseInt(input.triggerDate.slice(0, 4), 10);
  const holidays = await loadHolidaysForYear(triggerYear);

  const assumptions: ComputeAssumptions | undefined = input.assumptions
    ? {
        courtGrantedExtensionDays: input.assumptions.courtGrantedExtensionDays,
        judicialVacationApplicableOverride: input.assumptions.judicialVacationApplicableOverride,
        specialProcedureCode: input.assumptions.specialProcedureCode,
      }
    : undefined;

  const result = computeDeadline(rule, input.triggerDate, holidays, assumptions);

  return {
    dueDate: result.dueDate,
    ruleVersionId: result.ruleVersionId,
    confidenceLevel: result.confidenceLevel,
    requiresLawyerReview: result.requiresLawyerReview,
    basis: result.basis,
    steps: result.steps,
    warnings: result.warnings,
  };
}

export async function createFromComputationAction(
  actor: ActorContext,
  input: DeadlineCreateFromComputationRequest,
): Promise<DeadlineCreateFromComputationResponse> {
  const computeResult = await computeDeadlineAction(actor, {
    jurisdiction: input.jurisdiction,
    ruleKey: input.ruleKey,
    triggerEvent: input.triggerEvent,
    triggerDate: input.triggerDate,
    assumptions: input.assumptions,
  });

  return withTenantContext(actor.tenantId, async (tx) => {
    const [matterRow] = await tx
      .select({ id: schema.matter.id })
      .from(schema.matter)
      .where(
        and(
          eq(schema.matter.id, input.matterId),
          eq(schema.matter.deletedAt, null as unknown as Date),
        ),
      )
      .limit(1);

    if (!matterRow) {
      throw new ApiErrorException(ErrorCodes.NOT_FOUND, "Matter not found");
    }

    const [row] = await tx
      .insert(schema.deadline)
      .values({
        tenantId: actor.tenantId,
        matterId: input.matterId,
        label: input.label,
        dueAt: new Date(computeResult.dueDate),
        basis: computeResult.basis,
        source: "ai_suggested",
        confirmation: "needs_review",
        createdByUserId: actor.userId,
        ruleVersionId: computeResult.ruleVersionId,
        computeSteps: computeResult.steps,
        warnings: computeResult.warnings,
      })
      .returning({
        id: schema.deadline.id,
        dueAt: schema.deadline.dueAt,
        ruleVersionId: schema.deadline.ruleVersionId,
      });

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.createFromComputation",
      resourceType: "deadline",
      resourceId: row.id,
      metadata: {
        matterId: input.matterId,
        ruleKey: input.ruleKey,
        jurisdiction: input.jurisdiction,
        triggerEvent: input.triggerEvent,
        triggerDate: input.triggerDate,
        dueDate: computeResult.dueDate,
        ruleVersionId: computeResult.ruleVersionId,
      },
    });

    return {
      id: row.id,
      dueDate: row.dueAt.toISOString(),
      confirmation: "needs_review" as const,
      // biome-ignore lint/style/noNonNullAssertion: known non-null
      ruleVersionId: row.ruleVersionId!,
    };
  });
}

export async function overrideDeadlineAction(
  actor: ActorContext,
  input: DeadlineOverrideRequest,
): Promise<DeadlineOverrideResponse> {
  return withTenantContext(actor.tenantId, async (tx) => {
    const [deadlineRow] = await tx
      .select()
      .from(schema.deadline)
      .where(eq(schema.deadline.id, input.deadlineId))
      .limit(1);

    if (!deadlineRow) {
      throw new ApiErrorException(ErrorCodes.NOT_FOUND, "Deadline not found");
    }

    const beforeDueDate = deadlineRow.dueAt.toISOString().slice(0, 10);

    let afterDueDate = beforeDueDate;

    if (input.overrideKind === "extension_days") {
      const extDays = parseInt(input.newValue, 10);
      if (Number.isNaN(extDays)) {
        throw new ApiErrorException(
          ErrorCodes.VALIDATION_ERROR,
          "newValue must be a number of days for extension_days override",
        );
      }
      const d = new Date(deadlineRow.dueAt);
      d.setUTCDate(d.getUTCDate() + extDays);
      afterDueDate = d.toISOString().slice(0, 10);
    } else {
      afterDueDate = input.newValue.slice(0, 10);
    }

    const [overrideRow] = await tx
      .insert(schema.deadlineOverride)
      .values({
        tenantId: actor.tenantId,
        deadlineId: input.deadlineId,
        overrideKind: input.overrideKind,
        oldValue: beforeDueDate,
        newValue: afterDueDate,
        reason: input.reason,
        legalBasis: input.legalBasis ?? null,
        beforeDueDate,
        afterDueDate,
        actorUserId: actor.userId,
      })
      .returning({
        id: schema.deadlineOverride.id,
        createdAt: schema.deadlineOverride.createdAt,
      });

    await tx
      .update(schema.deadline)
      .set({
        dueAt: new Date(`${afterDueDate}T23:59:59.000Z`),
        isOverridden: true,
        updatedAt: new Date(),
      })
      .where(eq(schema.deadline.id, input.deadlineId));

    await writeAuditEvent(tx, {
      actorUserId: actor.userId,
      action: "deadline.override",
      resourceType: "deadline",
      resourceId: input.deadlineId,
      metadata: {
        overrideKind: input.overrideKind,
        oldValue: beforeDueDate,
        newValue: afterDueDate,
        reason: input.reason,
        legalBasis: input.legalBasis,
        overrideId: overrideRow.id,
      },
    });

    return {
      id: overrideRow.id,
      deadlineId: input.deadlineId,
      beforeDueDate,
      afterDueDate,
      createdAt: overrideRow.createdAt.toISOString(),
    };
  });
}

export async function listLegalRulesAction(
  _actor: ActorContext,
  input: LegalRuleListRequest,
): Promise<LegalRuleListResponse> {
  const filters = [
    input.jurisdiction ? eq(schema.legalDeadlineRule.jurisdiction, input.jurisdiction) : undefined,
    input.ruleKey ? eq(schema.legalDeadlineRule.ruleKey, input.ruleKey) : undefined,
    input.status ? eq(schema.legalDeadlineRule.status, input.status) : undefined,
  ].filter(Boolean);

  const rows = await db
    .select()
    .from(schema.legalDeadlineRule)
    .where(filters.length > 0 ? and(...filters) : undefined);

  return {
    items: rows.map((r) => ({
      id: r.id,
      ruleKey: r.ruleKey,
      jurisdiction: r.jurisdiction,
      procedureType: r.procedureType ?? undefined,
      triggerEvent: r.triggerEvent,
      durationValue: r.durationValue,
      durationUnit: r.durationUnit,
      countingMethod: r.countingMethod,
      judicialVacationPolicy: r.judicialVacationPolicy,
      legalBasis: r.legalBasis,
      effectiveFrom: r.effectiveFrom,
      effectiveTo: r.effectiveTo ?? undefined,
      status: r.status,
      requiresLawyerReview: r.requiresLawyerReview,
      confidenceLevel: r.confidenceLevel,
      sourceRef: r.sourceRef ?? undefined,
    })),
  };
}

export async function listHolidaysAction(
  _actor: ActorContext,
  input: HolidayListRequest,
): Promise<HolidayListResponse> {
  const filters = [
    input.year ? eq(schema.legalHolidayCalendar.year, input.year) : undefined,
    input.type ? eq(schema.legalHolidayCalendar.type, input.type) : undefined,
  ].filter(Boolean);

  const rows = await db
    .select()
    .from(schema.legalHolidayCalendar)
    .where(filters.length > 0 ? and(...filters) : undefined);

  return {
    items: rows.map((r) => ({
      id: r.id,
      date: r.date,
      name: r.name,
      type: r.type,
      year: r.year,
      sourceRef: r.sourceRef ?? undefined,
    })),
  };
}

export { AmbiguousRuleError, NoMatchingRuleError };
