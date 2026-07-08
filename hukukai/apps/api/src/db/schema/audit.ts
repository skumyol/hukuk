import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { consentScopeEnum, legalBasisEnum, transferBasisEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { client } from "./matters";

// SPEC-001 §6.9 — Audit, consent, retention (compliance)

export const auditEvent = pgTable(
  "audit_event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenant.id),
    actorUserId: uuid("actor_user_id").references(() => appUser.id),
    action: text("action").notNull(),
    resourceType: text("resource_type").notNull(),
    resourceId: uuid("resource_id"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    metadata: jsonb("metadata").notNull().default({}),
    prevHash: text("prev_hash"),
    rowHash: text("row_hash"),
  },
  (t) => ({
    tenantOccurredIdx: index("audit_event_tenant_occurred_idx").on(t.tenantId, t.occurredAt),
    tenantResourceIdx: index("audit_event_tenant_resource_idx").on(
      t.tenantId,
      t.resourceType,
      t.resourceId,
    ),
  }),
);

export const consentRecord = pgTable(
  "consent_record",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    subjectClientId: uuid("subject_client_id").references(() => client.id),
    scope: consentScopeEnum("scope").notNull(),
    granted: boolean("granted").notNull(),
    grantedByUserId: uuid("granted_by_user_id")
      .notNull()
      .references(() => appUser.id),
    grantedAt: timestamp("granted_at", { withTimezone: true }).notNull().defaultNow(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    textRef: text("text_ref"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantScopeIdx: index("consent_record_tenant_scope_idx").on(t.tenantId, t.scope),
  }),
);

export const processingBasisRecord = pgTable(
  "processing_basis_record",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    subjectClientId: uuid("subject_client_id").references(() => client.id),
    purpose: text("purpose").notNull(),
    processorId: uuid("processor_id").references(() => processorRegistry.id),
    legalBasis: legalBasisEnum("legal_basis").notNull(),
    transferBasis: transferBasisEnum("transfer_basis").notNull().default("none"),
    dataRegion: text("data_region"),
    policyVersion: text("policy_version").notNull(),
    consentId: uuid("consent_id").references(() => consentRecord.id),
    validFrom: timestamp("valid_from", { withTimezone: true }).notNull().defaultNow(),
    validUntil: timestamp("valid_until", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantPurposeIdx: index("processing_basis_tenant_purpose_idx").on(t.tenantId, t.purpose),
    tenantSubjectIdx: index("processing_basis_tenant_subject_idx").on(
      t.tenantId,
      t.subjectClientId,
    ),
  }),
);

export const processorRegistry = pgTable("processor_registry", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id").references(() => tenant.id), // nullable = global default
  name: text("name").notNull(),
  serviceKind: text("service_kind").notNull(),
  role: text("role").notNull(),
  country: text("country"),
  region: text("region"),
  dpaRef: text("dpa_ref"),
  transferBasis: transferBasisEnum("transfer_basis").notNull().default("none"),
  standardContractType: text("standard_contract_type"),
  standardContractRef: text("standard_contract_ref"),
  subprocessorChain: jsonb("subprocessor_chain").notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const retentionPolicy = pgTable("retention_policy", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenant.id),
  resourceType: text("resource_type").notNull(),
  retainDays: integer("retain_days"),
  action: text("action"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
