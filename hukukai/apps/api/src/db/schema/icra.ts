import {
  bigint,
  boolean,
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { tenant } from "./identity";
import { matter } from "./matters";
import { party } from "./parties";

// SPEC-001 §6.10 — İcra (dormant — defined so dava→icra is additive)

export const enforcementFile = pgTable(
  "enforcement_file",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    matterId: uuid("matter_id")
      .notNull()
      .references(() => matter.id),
    creditorPartyId: uuid("creditor_party_id")
      .notNull()
      .references(() => party.id),
    debtorPartyId: uuid("debtor_party_id")
      .notNull()
      .references(() => party.id),
    icraDairesi: text("icra_dairesi"),
    dosyaNo: text("dosya_no"),
    principalKurus: bigint("principal_kurus", { mode: "number" }).notNull().default(0),
    interestRate: numeric("interest_rate", { precision: 9, scale: 6 }),
    interestType: text("interest_type"),
    interestStartDate: date("interest_start_date"),
    stage: text("stage"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantMatterIdx: index("enforcement_file_tenant_matter_idx").on(t.tenantId, t.matterId),
  }),
);
