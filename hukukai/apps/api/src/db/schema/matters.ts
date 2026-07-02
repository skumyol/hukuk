import {
  boolean,
  date,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bytea, citext } from "./custom-types";
import { clientKindEnum, matterKindEnum, matterStatusEnum } from "./enums";
import { appUser, tenant } from "./identity";

// SPEC-001 §6.2 — Clients & matters

export const client = pgTable(
  "client",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    kind: clientKindEnum("kind").notNull(),
    displayName: text("display_name").notNull(),
    tcknEnc: bytea("tckn_enc"),
    vkn: text("vkn"),
    email: citext("email"),
    phone: text("phone"),
    address: text("address"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantNameIdx: index("client_tenant_name_idx").on(t.tenantId, t.displayName),
  }),
);

export const matter = pgTable(
  "matter",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    clientId: uuid("client_id")
      .notNull()
      .references(() => client.id),
    title: text("title").notNull(),
    kind: matterKindEnum("kind").notNull(),
    status: matterStatusEnum("status").notNull().default("open"),
    ownerUserId: uuid("owner_user_id").references(() => appUser.id),
    openedOn: date("opened_on"),
    referenceCode: text("reference_code"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantStatusIdx: index("matter_tenant_status_idx").on(t.tenantId, t.status),
    tenantOwnerIdx: index("matter_tenant_owner_idx").on(t.tenantId, t.ownerUserId),
    tenantRefIdx: uniqueIndex("matter_tenant_ref_idx").on(t.tenantId, t.referenceCode),
  }),
);

export const matterAssignment = pgTable(
  "matter_assignment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id),
    roleOnMatter: text("role_on_matter"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantMatterUserIdx: uniqueIndex("matter_assignment_tenant_matter_user_idx").on(
      t.tenantId,
      t.matterId,
      t.userId,
    ),
  }),
);
