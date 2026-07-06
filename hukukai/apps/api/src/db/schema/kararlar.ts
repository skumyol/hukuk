import { boolean, index, pgEnum, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { appUser } from "./identity";
import { matter } from "./matters";
import { tenant } from "./identity";

// SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)

export const courtSourceEnum = pgEnum("court_source", [
  "yargitay",
  "danistay",
  "aym",
  "emsal",
  "uyusmazlik",
  "bedesten",
]);

// Tenant-scoped pinned precedents — copied from public kararlar into tenant's RAG index.
export const pinnedPrecedent = pgTable(
  "pinned_precedent",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id").references(() => matter.id),
    decisionId: text("decision_id").notNull(),
    court: courtSourceEnum("court").notNull(),
    daire: text("daire"),
    date: text("date"),
    esasNo: text("esas_no"),
    kararNo: text("karar_no"),
    snippet: text("snippet").notNull(),
    sourceUrl: text("source_url"),
    pinnedByUserId: uuid("pinned_by_user_id")
      .notNull()
      .references(() => appUser.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantCourtIdx: index("pinned_precedent_tenant_court_idx").on(t.tenantId, t.court),
    tenantMatterIdx: index("pinned_precedent_tenant_matter_idx").on(t.tenantId, t.matterId),
    tenantDecisionIdx: index("pinned_precedent_tenant_decision_idx").on(t.tenantId, t.decisionId),
  }),
);
