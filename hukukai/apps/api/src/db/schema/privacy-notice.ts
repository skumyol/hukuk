import {
  boolean,
  index,
  integer,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { consentScopeEnum } from "./enums";
import { appUser, tenant } from "./identity";

// KVKK m.10 — Aydınlatma metni & açık rıza metinleri (launch-blocker L2)
// Versioned privacy notices per tenant, customizable per law firm.

export const noticeKindEnum = pgEnum("notice_kind", [
  "aydinlatma",
  "acik_riza",
]);

export const privacyNotice = pgTable(
  "privacy_notice",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenant.id), // null = system default template
    kind: noticeKindEnum("kind").notNull(),
    scope: consentScopeEnum("scope"), // null for aydinlatma, set for acik_riza
    title: text("title").notNull(),
    body: text("body").notNull(), // markdown content
    version: integer("version").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => appUser.id),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantKindScopeIdx: index("privacy_notice_tenant_kind_scope_idx").on(
      t.tenantId,
      t.kind,
      t.scope,
    ),
  }),
);
