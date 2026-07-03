import {
  bigint,
  boolean,
  char,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { aiRun } from "./ai";
import { tsvector, vector } from "./custom-types";
import { aiVerificationEnum, docSourceKindEnum, docStatusEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { job } from "./jobs";
import { matter } from "./matters";

// SPEC-001 §6.6 — Documents & citations

export const document = pgTable(
  "document",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    sourceKind: docSourceKindEnum("source_kind").notNull().default("upload"),
    originalFilename: text("original_filename").notNull(),
    mimeType: text("mime_type"),
    byteSize: bigint("byte_size", { mode: "number" }),
    contentSha256: char("content_sha256", { length: 64 }),
    storageKey: text("storage_key").notNull(),
    status: docStatusEnum("status").notNull().default("uploaded"),
    pageCount: integer("page_count"),
    ocrConfidence: numeric("ocr_confidence", { precision: 4, scale: 3 }),
    uploadedByUserId: uuid("uploaded_by_user_id").references(() => appUser.id),
    processingJobId: uuid("processing_job_id").references(() => job.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantMatterIdx: index("document_tenant_matter_idx").on(t.tenantId, t.matterId),
    tenantStatusIdx: index("document_tenant_status_idx").on(t.tenantId, t.status),
    tenantShaIdx: uniqueIndex("document_tenant_sha_idx").on(t.tenantId, t.contentSha256),
  }),
);

export const documentVersion = pgTable(
  "document_version",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id),
    version: integer("version").notNull(),
    storageKey: text("storage_key").notNull(),
    contentSha256: char("content_sha256", { length: 64 }),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantDocVersionIdx: uniqueIndex("doc_version_tenant_doc_version_idx").on(
      t.tenantId,
      t.documentId,
      t.version,
    ),
  }),
);

export const documentChunk = pgTable(
  "document_chunk",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id),
    chunkIndex: integer("chunk_index").notNull(),
    page: integer("page"),
    text: text("text").notNull(),
    tokenCount: integer("token_count"),
    tsv: tsvector("tsv"),
    embedding: vector("embedding"),
    embeddingModelVersion: text("embedding_model_version"),
    lowConfidence: boolean("low_confidence").notNull().default(false),
    audioStartSec: numeric("audio_start_sec", { precision: 10, scale: 3 }),
    audioEndSec: numeric("audio_end_sec", { precision: 10, scale: 3 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantDocChunkIdx: uniqueIndex("doc_chunk_tenant_doc_chunk_idx").on(
      t.tenantId,
      t.documentId,
      t.chunkIndex,
    ),
  }),
);

export const citationSpan = pgTable(
  "citation_span",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    aiRunId: uuid("ai_run_id")
      .notNull()
      .references(() => aiRun.id),
    documentId: uuid("document_id")
      .notNull()
      .references(() => document.id),
    chunkId: uuid("chunk_id").references(() => documentChunk.id),
    page: integer("page"),
    snippet: text("snippet"),
    verification: aiVerificationEnum("verification").notNull().default("unverified"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantAiRunIdx: index("citation_span_tenant_ai_run_idx").on(t.tenantId, t.aiRunId),
  }),
);
