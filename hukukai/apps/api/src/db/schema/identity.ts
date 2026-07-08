import {
  boolean,
  char,
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { bytea, citext } from "./custom-types";
import { packageCodeEnum, userRoleEnum } from "./enums";

// SPEC-001 §6.1 — Identity & tenancy

// Root table — not tenant-scoped itself, no RLS
export const tenant = pgTable("tenant", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  dataRegion: text("data_region").notNull().default("eu"),
  packageCode: packageCodeEnum("package_code").notNull().default("starter"),
  isActive: boolean("is_active").notNull().default(true),
  // SPEC-007 §3 (D10) — per-tenant data key encrypted by master key (envelope encryption)
  // Null until tenant data key is provisioned; stored as bytea (encrypted DEK blob)
  encryptedDataKey: bytea("encrypted_data_key"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appUser = pgTable(
  "app_user",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    kratosId: text("kratos_id").unique(),
    email: citext("email").notNull(),
    displayName: text("display_name").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    legalHold: boolean("legal_hold").notNull().default(false),
  },
  (t) => ({
    tenantEmailIdx: uniqueIndex("app_user_tenant_email_idx").on(t.tenantId, t.email),
  }),
);

// SPEC-006 §4 — Refresh tokens: revocable, httpOnly+secure cookie
// Stores SHA-256 hash of the token (never plaintext). Revoked on logout/role-change.
export const refreshToken = pgTable(
  "refresh_token",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id),
    tokenHash: text("token_hash").notNull(),
    sessionId: text("session_id").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tokenHashIdx: uniqueIndex("refresh_token_hash_idx").on(t.tokenHash),
    tenantUserIdx: index("refresh_token_tenant_user_idx").on(t.tenantId, t.userId),
  }),
);

export const roleAssignment = pgTable(
  "role_assignment",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id),
    role: userRoleEnum("role").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantUserRoleIdx: uniqueIndex("role_assignment_tenant_user_role_idx").on(
      t.tenantId,
      t.userId,
      t.role,
    ),
  }),
);

export const permissionGrant = pgTable(
  "permission_grant",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenant.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id),
    scope: text("scope").notNull(),
    effect: char("effect", { length: 1 }).notNull().default("A"), // A=allow, D=deny
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    tenantUserScopeIdx: uniqueIndex("permission_grant_tenant_user_scope_idx").on(
      t.tenantId,
      t.userId,
      t.scope,
    ),
  }),
);
