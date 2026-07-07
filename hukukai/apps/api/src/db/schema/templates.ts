import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { tenant } from "./identity";

// SPEC-014 §3 — Template risk level and status enums

export const templateRiskLevelEnum = pgEnum("template_risk_level", [
  "low",
  "medium",
  "high",
]);

export const templateStatusEnum = pgEnum("template_status", [
  "draft_internal",
  "lawyer_review_pending",
  "lawyer_reviewed",
  "active",
  "deprecated",
  "archived",
]);

// SPEC-014 §3 — Document Templates (Dilekçe & Contracts)
// tenant_id = null means system/global template (readable by all tenants, editable only by admin)
// RLS: system templates readable by all, tenant templates scoped to tenant

export const documentTemplate = pgTable(
  "document_template",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenant.id), // null = system/global
    name: text("name").notNull(),
    category: text("category").notNull(), // dilekçe|sozlesme|ihtarname|vekaletname|takip_talebi|...
    body: text("body").notNull(), // template with placeholders
    variables: jsonb("variables").notNull().default({}), // declared bindings + types
    jurisdiction: text("jurisdiction"),
    version: integer("version").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    lawyerReviewed: boolean("lawyer_reviewed").notNull().default(false),
    riskLevel: templateRiskLevelEnum("risk_level").notNull().default("high"),
    schema: jsonb("schema").default({}),
    status: templateStatusEnum("status").notNull().default("draft_internal"),
    reviewingLawyer: jsonb("reviewing_lawyer"),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantCategoryIdx: index("document_template_tenant_category_idx").on(t.tenantId, t.category),
  }),
);
