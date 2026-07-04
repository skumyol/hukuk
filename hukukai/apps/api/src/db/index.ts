import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = ReturnType<typeof createDb>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

const client = postgres(connectionString, {
  max: 20,
  prepare: false, // required for PgBouncer transaction mode
});

export const db = createDb(client);

function createDb(client: postgres.Sql) {
  return drizzle(client, { schema });
}

/**
 * Run a function inside a transaction with the tenant context set.
 * Sets `app.current_tenant` via `SET LOCAL` so RLS policies filter all queries.
 * (SPEC-001 §5, ADR-004)
 */
export async function withTenantContext<T>(
  tenantId: string,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!tenantId) {
    throw new Error("tenantId is required before opening a tenant-scoped transaction");
  }

  return db.transaction(async (tx) => {
    // SET LOCAL doesn't support parameterized values ($1) — use raw SQL with safe quoting
    await tx.execute(sql.raw(`set local app.current_tenant = '${tenantId.replace(/'/g, "''")}'`));
    return fn(tx);
  });
}

/**
 * Run a function in a transaction without tenant context (admin/system operations).
 * Use sparingly — only for cross-tenant admin jobs or migrations.
 */
export async function withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn(tx));
}

export { schema };
