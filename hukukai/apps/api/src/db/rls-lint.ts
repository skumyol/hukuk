import postgres from "postgres";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

// Tables that are tenant-owned and must have RLS (SPEC-001 §6.1–§6.11)
const TENANT_OWNED_TABLES = [
  "app_user",
  "role_assignment",
  "permission_grant",
  "client",
  "matter",
  "matter_assignment",
  "party",
  "court_file",
  "hearing",
  "interim_decision",
  "deadline",
  "task",
  "note",
  "document",
  "document_version",
  "document_chunk",
  "citation_span",
  "ai_run",
  "ai_claim",
  "job",
  "uyap_artifact",
  "audit_event",
  "consent_record",
  "processing_basis_record",
  "processor_registry",
  "retention_policy",
  "enforcement_file",
  "ledger_account",
  "ledger_entry",
  "notification",
  "notification_pref",
  "calendar_token",
  "pinned_precedent",
];

// Tables that are global reference — NO RLS (SPEC-001 §6.12)
const GLOBAL_TABLES = ["court_catalog", "mevzuat_cache"];

type RlsCheckRow = {
  tablename: string;
  rowsecurity: boolean;
  forcerowsecurity: boolean;
  policy_count: string;
};

export async function runRlsLint(): Promise<{ passed: boolean; failures: string[] }> {
  const client = postgres(connectionString, { max: 1, prepare: false });
  const failures: string[] = [];

  try {
    const rows = await client<RlsCheckRow[]>`
      SELECT
        c.relname AS tablename,
        c.relrowsecurity AS rowsecurity,
        c.relforcerowsecurity AS forcerowsecurity,
        COALESCE(p.policy_count, '0')::text AS policy_count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN (
        SELECT tablename, count(*) AS policy_count
        FROM pg_policies
        GROUP BY tablename
      ) p ON p.tablename = c.relname
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relname != 'tenant'
        AND c.relname != ALL(${GLOBAL_TABLES}::text[])
    `;

    const tableMap = new Map(rows.map((r) => [r.tablename, r]));

    for (const table of TENANT_OWNED_TABLES) {
      const row = tableMap.get(table);
      if (!row) {
        failures.push(`Table "${table}" not found in database — did migrations run?`);
        continue;
      }
      if (!row.rowsecurity) {
        failures.push(`Table "${table}" does not have RLS enabled (rowsecurity=false)`);
      }
      if (!row.forcerowsecurity) {
        failures.push(`Table "${table}" does not have FORCE RLS (forcerowsecurity=false)`);
      }
      if (row.policy_count === "0") {
        failures.push(`Table "${table}" has no RLS policy`);
      }
    }

    // Verify global tables do NOT have RLS
    for (const table of GLOBAL_TABLES) {
      const row = tableMap.get(table);
      if (row?.rowsecurity) {
        failures.push(`Global table "${table}" should NOT have RLS enabled`);
      }
    }
  } finally {
    await client.end();
  }

  return { passed: failures.length === 0, failures };
}

async function main() {
  console.log("[rls-lint] checking RLS coverage…");
  const { passed, failures } = await runRlsLint();

  if (passed) {
    console.log("[rls-lint] ✅ all tenant-owned tables have enable+force RLS + policy");
    console.log("[rls-lint] ✅ global tables have no RLS (by design)");
    process.exit(0);
  }

  console.error("[rls-lint] ❌ RLS coverage failures:");
  for (const f of failures) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
}

// Run if called directly
if (import.meta.main) {
  main().catch((err) => {
    console.error("[rls-lint] error:", err);
    process.exit(1);
  });
}
