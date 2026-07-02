import { boolean, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { bytea } from "./custom-types";
import { judicialBranchEnum, partyRoleEnum } from "./enums";
import { tenant } from "./identity";
import { client, matter } from "./matters";

// SPEC-001 §6.3 — Parties & court file

export const party = pgTable(
  "party",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    role: partyRoleEnum("role").notNull(),
    displayName: text("display_name").notNull(),
    isClient: boolean("is_client").notNull().default(false),
    clientId: uuid("client_id").references(() => client.id),
    tcknEnc: bytea("tckn_enc"),
    vkn: text("vkn"),
    contact: text("contact"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantMatterIdx: index("party_tenant_matter_idx").on(t.tenantId, t.matterId),
  }),
);

export const courtFile = pgTable(
  "court_file",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    esasNo: text("esas_no"),
    kararNo: text("karar_no"),
    courtName: text("court_name"),
    courtUnit: text("court_unit"),
    branch: judicialBranchEnum("branch"),
    uyapFileRef: text("uyap_file_ref"),
    openedOn: date("opened_on"),
    status: text("status"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantMatterIdx: index("court_file_tenant_matter_idx").on(t.tenantId, t.matterId),
    tenantEsasIdx: index("court_file_tenant_esas_idx").on(t.tenantId, t.esasNo),
  }),
);
