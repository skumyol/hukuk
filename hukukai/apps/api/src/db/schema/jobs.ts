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
import { document } from "./documents";
import { jobKindEnum, jobStatusEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { matter } from "./matters";

// SPEC-001 §6.8 — UYAP & UETS jobs

export const job = pgTable(
  "job",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    kind: jobKindEnum("kind").notNull(),
    status: jobStatusEnum("status").notNull().default("queued"),
    matterId: uuid("matter_id").references(() => matter.id),
    payload: jsonb("payload").notNull().default({}),
    resultRef: text("result_ref"),
    error: text("error"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts"),
    idempotencyKey: text("idempotency_key"),
    deadLetter: boolean("dead_letter").notNull().default(false),
    requiresUserConfirmation: boolean("requires_user_confirmation").notNull().default(false),
    confirmedByUserId: uuid("confirmed_by_user_id").references(() => appUser.id),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => appUser.id),
    startedAt: timestamp("started_at", { withTimezone: true }),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    lastHeartbeatAt: timestamp("last_heartbeat_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantStatusKindIdx: index("job_tenant_status_kind_idx").on(t.tenantId, t.status, t.kind),
    tenantCreatedIdx: index("job_tenant_created_idx").on(t.tenantId, t.createdAt),
    idempotencyKeyIdx: index("job_idempotency_key_idx").on(t.tenantId, t.idempotencyKey),
  }),
);

export const uyapArtifact = pgTable(
  "uyap_artifact",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    jobId: uuid("job_id")
      .notNull()
      .references(() => job.id),
    kind: text("kind"),
    storageKey: text("storage_key"),
    documentId: uuid("document_id").references(() => document.id),
    meta: jsonb("meta").notNull().default({}),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantJobIdx: index("uyap_artifact_tenant_job_idx").on(t.tenantId, t.jobId),
  }),
);
