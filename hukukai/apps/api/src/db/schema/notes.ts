import { boolean, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { noteTypeEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { matter } from "./matters";

// SPEC-001 §6.5 — Notes

export const note = pgTable(
  "note",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => appUser.id),
    type: noteTypeEnum("type").notNull().default("legal_source"),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantMatterIdx: index("note_tenant_matter_idx").on(t.tenantId, t.matterId),
  }),
);
