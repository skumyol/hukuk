import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type DB = ReturnType<typeof createDb>;
export type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@127.0.0.1:5432/hukukai";

function createDb(client: postgres.Sql) {
  return drizzle(client, { schema });
}

let client: postgres.Sql | null = null;
let dbInstance: ReturnType<typeof createDb> | null = null;

function getDb(): ReturnType<typeof createDb> {
  if (!client) {
    client = postgres(connectionString, {
      max: 20,
      prepare: false, // required for PgBouncer transaction mode
    });
  }
  dbInstance ??= createDb(client);
  return dbInstance;
}

export const db = new Proxy({} as ReturnType<typeof createDb>, {
  get(_target, prop, receiver) {
    const actual = getDb();
    const value = Reflect.get(actual, prop, receiver);
    return typeof value === "function" ? value.bind(actual) : value;
  },
});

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

  return getDb().transaction(async (tx) => {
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
  return getDb().transaction(async (tx) => fn(tx));
}

export { schema };
