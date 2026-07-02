import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { consentRecord, processingBasisRecord } from "./audit";
import { aiDataClassEnum, aiVerificationEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { matter } from "./matters";

// SPEC-001 §6.7 — AI records (provenance — ADR-005)

export const aiRun = pgTable(
  "ai_run",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id").references(() => matter.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id),
    mode: text("mode").notNull(),
    dataClass: aiDataClassEnum("data_class").notNull(),
    provider: text("provider"),
    model: text("model"),
    region: text("region"),
    masked: boolean("masked").notNull().default(false),
    processingBasisId: uuid("processing_basis_id").references(() => processingBasisRecord.id),
    consentId: uuid("consent_id").references(() => consentRecord.id),
    promptTokens: integer("prompt_tokens"),
    completionTokens: integer("completion_tokens"),
    confidence: numeric("confidence", { precision: 4, scale: 3 }),
    status: text("status"),
    answer: text("answer"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantMatterIdx: index("ai_run_tenant_matter_idx").on(t.tenantId, t.matterId),
    tenantCreatedIdx: index("ai_run_tenant_created_idx").on(t.tenantId, t.createdAt),
  }),
);

export const aiClaim = pgTable("ai_claim", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenant.id),
  aiRunId: uuid("ai_run_id")
    .notNull()
    .references(() => aiRun.id),
  claimText: text("claim_text").notNull(),
  verification: aiVerificationEnum("verification").notNull().default("unverified"),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
