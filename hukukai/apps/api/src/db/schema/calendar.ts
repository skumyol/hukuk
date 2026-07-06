import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  jsonb,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { deadlineConfirmEnum, deadlineSourceEnum, taskStatusEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { job } from "./jobs";
import { matter } from "./matters";
import { courtFile } from "./parties";

// SPEC-001 §6.4 — Calendar: hearings, interim decisions, deadlines, tasks

export const hearing = pgTable(
  "hearing",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    courtFileId: uuid("court_file_id").references(() => courtFile.id),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }).notNull(),
    location: text("location"),
    kind: text("kind"),
    outcome: text("outcome"),
    source: deadlineSourceEnum("source").notNull().default("manual"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantScheduledIdx: index("hearing_tenant_scheduled_idx").on(t.tenantId, t.scheduledAt),
  }),
);

export const interimDecision = pgTable("interim_decision", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenant.id),
  matterId: uuid("matter_id")
    .notNull()
    .references(() => matter.id),
  hearingId: uuid("hearing_id").references(() => hearing.id),
  decidedOn: date("decided_on"),
  text: text("text").notNull(),
  actionRequired: boolean("action_required").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp("deleted_at", { withTimezone: true }),
  legalHold: boolean("legal_hold").notNull().default(false),
});

export const deadline = pgTable(
  "deadline",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    label: text("label").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    basis: text("basis"),
    source: deadlineSourceEnum("source").notNull().default("manual"),
    confirmation: deadlineConfirmEnum("confirmation").notNull().default("needs_review"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => appUser.id),
    createdByJobId: uuid("created_by_job_id").references(() => job.id),
    ruleVersionId: uuid("rule_version_id"),
    computeSteps: jsonb("compute_steps"),
    warnings: jsonb("warnings"),
    isOverridden: boolean("is_overridden").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantDueIdx: index("deadline_tenant_due_idx")
      .on(t.tenantId, t.dueAt)
      .where(sql`${t.completedAt} is null and ${t.deletedAt} is null`),
    tenantConfirmIdx: index("deadline_tenant_confirm_idx").on(t.tenantId, t.confirmation),
  }),
);

export const task = pgTable(
  "task",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id").references(() => matter.id),
    title: text("title").notNull(),
    status: taskStatusEnum("status").notNull().default("todo"),
    assigneeUserId: uuid("assignee_user_id").references(() => appUser.id),
    dueAt: timestamp("due_at", { withTimezone: true }),
    priority: smallint("priority").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantAssigneeStatusIdx: index("task_tenant_assignee_status_idx").on(
      t.tenantId,
      t.assigneeUserId,
      t.status,
    ),
  }),
);
