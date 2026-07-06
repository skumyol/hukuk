import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";
import { appUser, tenant } from "./identity";
import { deadline } from "./calendar";

// SPEC-013 — Deadline engine schema

export const jurisdictionEnum = pgEnum("jurisdiction", ["HMK", "CMK", "IYUK", "IIK", "custom"]);
export const triggerEventEnum = pgEnum("trigger_event", [
  "tebligat",
  "tefhim",
  "gerekceli_karar_tebligi",
  "ilan",
  "ogrenme",
  "mahkeme_karari",
]);
export const durationUnitEnum = pgEnum("duration_unit", [
  "day",
  "week",
  "month",
  "year",
  "working_day",
]);
export const countingMethodEnum = pgEnum("counting_method", ["calendar", "working"]);
export const judicialVacationPolicyEnum = pgEnum("judicial_vacation_policy", [
  "hmk_extension",
  "iyuk_extension",
  "cmk_extension",
  "does_not_apply",
  "icra_special",
]);
export const confidenceLevelEnum = pgEnum("confidence_level", [
  "lawyer_validated",
  "lawyer_draft",
  "system_estimate",
]);
export const ruleStatusEnum = pgEnum("rule_status", ["draft", "active", "deprecated"]);
export const holidayTypeEnum = pgEnum("holiday_type", [
  "official_holiday",
  "judicial_vacation",
  "icra_special",
  "weekend_override",
]);
export const deadlineOverrideKindEnum = pgEnum("deadline_override_kind", [
  "trigger_date",
  "trigger_event",
  "rule_version",
  "extension_days",
  "judicial_vacation_applicability",
  "special_procedure",
]);

// Global reference table — no tenant_id, no RLS (SPEC-013 §3.2)
export const legalDeadlineRule = pgTable(
  "legal_deadline_rule",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ruleKey: text("rule_key").notNull(),
    jurisdiction: jurisdictionEnum("jurisdiction").notNull(),
    procedureType: text("procedure_type"),
    triggerEvent: triggerEventEnum("trigger_event").notNull(),
    durationValue: integer("duration_value").notNull(),
    durationUnit: durationUnitEnum("duration_unit").notNull(),
    countingMethod: countingMethodEnum("counting_method").notNull(),
    triggerDayIncluded: boolean("trigger_day_included").notNull().default(false),
    lastDayHolidayPolicy: text("last_day_holiday_policy").notNull().default("roll_forward"),
    judicialVacationPolicy: judicialVacationPolicyEnum("judicial_vacation_policy").notNull(),
    legalBasis: text("legal_basis").notNull(),
    effectiveFrom: date("effective_from").notNull(),
    effectiveTo: date("effective_to"),
    exceptions: jsonb("exceptions").notNull().default({}),
    status: ruleStatusEnum("status").notNull().default("draft"),
    requiresLawyerReview: boolean("requires_lawyer_review").notNull().default(true),
    confidenceLevel: confidenceLevelEnum("confidence_level").notNull().default("lawyer_draft"),
    sourceRef: text("source_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    jurisdictionRuleTriggerIdx: index("legal_deadline_rule_juris_rule_trigger_idx").on(
      t.jurisdiction,
      t.ruleKey,
      t.triggerEvent,
    ),
    effectiveIdx: index("legal_deadline_rule_effective_idx").on(t.effectiveFrom, t.effectiveTo),
  }),
);

// Global reference table — no tenant_id, no RLS (SPEC-013 §3.3)
export const legalHolidayCalendar = pgTable(
  "legal_holiday_calendar",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    date: date("date").notNull(),
    name: text("name").notNull(),
    type: holidayTypeEnum("type").notNull(),
    year: smallint("year").notNull(),
    sourceRef: text("source_ref"),
  },
  (t) => ({
    dateIdx: index("legal_holiday_calendar_date_idx").on(t.date),
    yearTypeIdx: index("legal_holiday_calendar_year_type_idx").on(t.year, t.type),
    dateUnique: unique("legal_holiday_calendar_date_unique").on(t.date),
  }),
);

// Tenant-scoped table — RLS enforced (SPEC-013 §4)
export const deadlineOverride = pgTable(
  "deadline_override",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    deadlineId: uuid("deadline_id")
      .notNull()
      .references(() => deadline.id),
    overrideKind: deadlineOverrideKindEnum("override_kind").notNull(),
    oldValue: text("old_value"),
    newValue: text("new_value").notNull(),
    reason: text("reason").notNull(),
    legalBasis: text("legal_basis"),
    beforeDueDate: date("before_due_date").notNull(),
    afterDueDate: date("after_due_date").notNull(),
    actorUserId: uuid("actor_user_id").references(() => appUser.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantDeadlineIdx: index("deadline_override_tenant_deadline_idx").on(t.tenantId, t.deadlineId),
  }),
);
