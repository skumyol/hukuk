import { readFileSync } from "node:fs";
import { join } from "node:path";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const connectionString =
  process.env.MIGRATION_DATABASE_URL ??
  process.env.DATABASE_URL ??
  "postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai";

async function main() {
  console.log("[migrate] connecting to database…");
  const client = postgres(connectionString, { max: 1, prepare: false });
  const db = drizzle(client);

  console.log("[migrate] running Drizzle migrations…");
  await migrate(db, { migrationsFolder: join(import.meta.dir, "migrations") });

  console.log("[migrate] applying RLS policies…");
  const rlsSql = readFileSync(join(import.meta.dir, "rls-policies.sql"), "utf-8");
  await client.unsafe(rlsSql);

  console.log("[migrate] applying audit_event INSERT-only grants…");
  // Grant privileges to the app role (hukukai_app)
  try {
    await client.unsafe("GRANT USAGE ON SCHEMA public TO hukukai_app;");
    await client.unsafe("GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO hukukai_app;");
    await client.unsafe("GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO hukukai_app;");
    await client.unsafe(
      "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO hukukai_app;",
    );
    await client.unsafe(
      "ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO hukukai_app;",
    );
    // Audit event: INSERT + SELECT only (no UPDATE/DELETE/TRUNCATE) for app role
    await client.unsafe("REVOKE ALL ON audit_event FROM hukukai_app;");
    await client.unsafe("GRANT INSERT, SELECT ON audit_event TO hukukai_app;");
  } catch (err) {
    console.log(
      "[migrate] note: grant/revoke issue:",
      err instanceof Error ? err.message : String(err),
    );
  }

  console.log("[migrate] done.");
  await client.end();
}

main().catch((err) => {
  console.error("[migrate] failed:", err);
  process.exit(1);
});
