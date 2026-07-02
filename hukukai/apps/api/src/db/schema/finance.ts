import { bigint, char, date, index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { ledgerEntryTypeEnum } from "./enums";
import { appUser, tenant } from "./identity";
import { client, matter } from "./matters";

// SPEC-001 §6.11 — Finance & ledger (dava-side now; icra reuses it)

export const ledgerAccount = pgTable("ledger_account", {
  id: uuid("id").primaryKey().defaultRandom(),
  tenantId: uuid("tenant_id")
    .notNull()
    .references(() => tenant.id),
  matterId: uuid("matter_id").references(() => matter.id),
  clientId: uuid("client_id").references(() => client.id),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const ledgerEntry = pgTable(
  "ledger_entry",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    accountId: uuid("account_id")
      .notNull()
      .references(() => ledgerAccount.id),
    entryType: ledgerEntryTypeEnum("entry_type").notNull(),
    amountKurus: bigint("amount_kurus", { mode: "number" }).notNull(),
    currency: char("currency", { length: 3 }).notNull().default("TRY"),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    valueDate: date("value_date"),
    sourceRef: text("source_ref"),
    memo: text("memo"),
    createdByUserId: uuid("created_by_user_id").references(() => appUser.id),
    reversalOfId: uuid("reversal_of_id"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantAccountOccurredIdx: index("ledger_entry_tenant_account_occurred_idx").on(
      t.tenantId,
      t.accountId,
      t.occurredAt,
    ),
  }),
);
