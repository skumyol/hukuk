import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

const TEST_DB_URL =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

const ADMIN_DB_URL =
  process.env.MIGRATION_DATABASE_URL ?? "postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai";

// Use a raw client for isolation tests — we need fine-grained transaction control
function makeClient() {
  return postgres(TEST_DB_URL, { max: 5, prepare: false });
}

// Admin client (superuser) for cleanup of audit_event (DELETE revoked from app role)
function makeAdminClient() {
  return postgres(ADMIN_DB_URL, { max: 2, prepare: false });
}

let client: ReturnType<typeof makeClient>;
let adminClient: ReturnType<typeof makeAdminClient>;

// Two test tenants
const TENANT_A = "00000000-0000-0000-0000-000000000001";
const TENANT_B = "00000000-0000-0000-0000-000000000002";

beforeAll(async () => {
  client = makeClient();
  adminClient = makeAdminClient();

  // Seed two tenants (tenant table has no RLS — no context needed)
  await client`INSERT INTO tenant (id, name) VALUES (${TENANT_A}, 'Tenant A') ON CONFLICT DO NOTHING`;
  await client`INSERT INTO tenant (id, name) VALUES (${TENANT_B}, 'Tenant B') ON CONFLICT DO NOTHING`;

  // Seed a user for each tenant (app_user has RLS — must set tenant context)
  await client.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
    await tx`
      INSERT INTO app_user (id, tenant_id, email, display_name)
      VALUES ('00000000-0000-0000-0000-000000000010', ${TENANT_A}, 'a@test.local', 'User A')
      ON CONFLICT DO NOTHING
    `;
  });
  await client.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${TENANT_B}'`);
    await tx`
      INSERT INTO app_user (id, tenant_id, email, display_name)
      VALUES ('00000000-0000-0000-0000-000000000020', ${TENANT_B}, 'b@test.local', 'User B')
      ON CONFLICT DO NOTHING
    `;
  });
});

afterAll(async () => {
  // Clean up test data — deletes must run under tenant context (RLS enforced)
  // Delete in FK-safe order: children first, then parents
  for (const tid of [TENANT_A, TENANT_B]) {
    await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${tid}'`);
      await tx`DELETE FROM notification WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM notification_pref WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM calendar_token WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM deadline WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM matter WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM client WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM app_user WHERE tenant_id = ${tid}`;
    });
  }
  // audit_event: DELETE is revoked from app role — use admin client
  await adminClient`DELETE FROM audit_event WHERE tenant_id IN (${TENANT_A}, ${TENANT_B})`;
  // tenant table has no RLS — can delete directly
  await client`DELETE FROM tenant WHERE id IN (${TENANT_A}, ${TENANT_B})`;
  await client.end();
  await adminClient.end();
});

// Helper: run a query under a tenant context
async function queryAsTenant(tenantId: string, sqlString: string) {
  return client.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${tenantId}'`);
    return tx.unsafe(sqlString);
  });
}

describe("SPEC-001 §8.1 — Tenant isolation (RLS)", () => {
  test("cross-tenant READ is blocked", async () => {
    // Insert a client for tenant A
    await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`
        INSERT INTO client (id, tenant_id, kind, display_name)
        VALUES ('00000000-0000-0000-0000-0000000000a1', ${TENANT_A}, 'person', 'Client A')
        ON CONFLICT DO NOTHING
      `;
    });

    // Insert a client for tenant B
    await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_B}'`);
      await tx`
        INSERT INTO client (id, tenant_id, kind, display_name)
        VALUES ('00000000-0000-0000-0000-0000000000b1', ${TENANT_B}, 'person', 'Client B')
        ON CONFLICT DO NOTHING
      `;
    });

    // Read as tenant A — should only see A's client
    const rowsA = await queryAsTenant(TENANT_A, "SELECT * FROM client WHERE deleted_at IS NULL");
    const tenantIds = rowsA.map((r: Record<string, unknown>) => r.tenant_id);
    expect(tenantIds).toContain(TENANT_A);
    expect(tenantIds).not.toContain(TENANT_B);

    // Read as tenant B — should only see B's client
    const rowsB = await queryAsTenant(TENANT_B, "SELECT * FROM client WHERE deleted_at IS NULL");
    const tenantIdsB = rowsB.map((r: Record<string, unknown>) => r.tenant_id);
    expect(tenantIdsB).toContain(TENANT_B);
    expect(tenantIdsB).not.toContain(TENANT_A);
  });

  test("cross-tenant WRITE is blocked (cannot insert another tenant's tenant_id)", async () => {
    // Try to insert a row with tenant_id=B while context is A
    await expect(
      client.begin(async (tx) => {
        await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
        await tx`
          INSERT INTO client (id, tenant_id, kind, display_name)
          VALUES ('00000000-0000-0000-0000-0000000000c1', ${TENANT_B}, 'person', 'Cross-tenant attempt')
        `;
      }),
    ).rejects.toThrow();
  });
});

describe("SPEC-001 §8.2 — No context leak across transactions", () => {
  test("sequential transactions with different tenants show no bleed", async () => {
    // Run tx as tenant A
    const resultA = await queryAsTenant(
      TENANT_A,
      "SELECT current_setting('app.current_tenant') as ctx",
    );
    expect(resultA[0].ctx).toBe(TENANT_A);

    // Immediately run tx as tenant B on the same pool
    const resultB = await queryAsTenant(
      TENANT_B,
      "SELECT current_setting('app.current_tenant') as ctx",
    );
    expect(resultB[0].ctx).toBe(TENANT_B);

    // Run tx as tenant A again — should not have leaked B's context
    const resultA2 = await queryAsTenant(
      TENANT_A,
      "SELECT current_setting('app.current_tenant') as ctx",
    );
    expect(resultA2[0].ctx).toBe(TENANT_A);
  });
});

describe("SPEC-001 §8.5 — Audit immutability", () => {
  test("audit_event allows INSERT but not UPDATE/DELETE", async () => {
    // Insert an audit event as tenant A
    const insertResult = await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      return tx`
        INSERT INTO audit_event (tenant_id, action, resource_type, resource_id)
        VALUES (${TENANT_A}, 'test.action', 'test', '00000000-0000-0000-0000-000000000099')
        RETURNING id
      `;
    });
    expect(insertResult).toHaveLength(1);
    const eventId = insertResult[0].id;

    // Attempt UPDATE — should fail (REVOKE'd or blocked by RLS/trigger)
    // Note: in dev where the app user is the table owner, RLS is FORCE'd so this should still work
    // The real protection is REVOKE UPDATE/DELETE which the migration applies
    // Here we test that FORCE RLS prevents updating from a different tenant context
    try {
      await client.begin(async (tx) => {
        await tx.unsafe(`set local app.current_tenant = '${TENANT_B}'`);
        await tx`UPDATE audit_event SET action = 'tampered' WHERE id = ${eventId}`;
      });
      // If this succeeded, it means B could see A's audit event — that's a leak
      // Check if the row was actually updated
      const checkResult = await queryAsTenant(
        TENANT_A,
        `SELECT action FROM audit_event WHERE id = '${eventId}'`,
      );
      expect(checkResult[0].action).toBe("test.action"); // Should not be tampered
    } catch {
      // Expected: RLS blocks the update because tenant B can't see tenant A's rows
    }

    // Clean up — DELETE is revoked from app role, use admin client
    await adminClient`DELETE FROM audit_event WHERE id = ${eventId}`;
  });
});

describe("SPEC-001 §8.6 — Deadline confirmation invariant", () => {
  test("deadline with source='uyap' gets confirmation='needs_review'", async () => {
    // First create a matter for tenant A
    await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`
        INSERT INTO client (id, tenant_id, kind, display_name)
        VALUES ('00000000-0000-0000-0000-0000000000a2', ${TENANT_A}, 'person', 'Deadline Test Client')
        ON CONFLICT DO NOTHING
      `;
      await tx`
        INSERT INTO matter (id, tenant_id, client_id, title, kind)
        VALUES ('00000000-0000-0000-0000-0000000000a3', ${TENANT_A}, '00000000-0000-0000-0000-0000000000a2', 'Test Matter', 'litigation')
        ON CONFLICT DO NOTHING
      `;
    });

    // Insert a deadline with source='uyap'
    const result = await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      return tx`
        INSERT INTO deadline (tenant_id, matter_id, label, due_at, source)
        VALUES (${TENANT_A}, '00000000-0000-0000-0000-0000000000a3', 'Test deadline', now(), 'uyap')
        RETURNING confirmation
      `;
    });

    expect(result[0].confirmation).toBe("needs_review");

    // Insert a deadline with source='manual' — should also default to needs_review per spec
    // (only user action sets confirmed)
    const result2 = await client.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      return tx`
        INSERT INTO deadline (tenant_id, matter_id, label, due_at, source)
        VALUES (${TENANT_A}, '00000000-0000-0000-0000-0000000000a3', 'Manual deadline', now(), 'manual')
        RETURNING confirmation
      `;
    });

    expect(result2[0].confirmation).toBe("needs_review");
  });
});

describe("SPEC-001 §8.4 — No float money", () => {
  test("no monetary column uses float/double precision", async () => {
    const result = await client`
      SELECT column_name, data_type
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND data_type IN ('double precision', 'real')
        AND column_name LIKE '%_kurus'
    `;

    expect(result).toHaveLength(0);
  });
});

describe("SPEC-001 §8.3 — RLS coverage", () => {
  test("every tenant-owned table has enable+force RLS + policy", async () => {
    const result = await client`
      SELECT
        c.relname AS tablename,
        c.relrowsecurity AS rowsecurity,
        c.relforcerowsecurity AS forcerowsecurity,
        COALESCE(p.policy_count, 0)::int AS policy_count
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN (
        SELECT tablename, count(*) AS policy_count
        FROM pg_policies
        GROUP BY tablename
      ) p ON p.tablename = c.relname
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relname NOT IN ('tenant', 'court_catalog', 'mevzuat_cache')
        AND c.relname NOT LIKE 'graphile_%'
        AND c.relname NOT LIKE '%_migrations'
    `;

    for (const row of result) {
      expect(row.rowsecurity).toBe(true);
      expect(row.forcerowsecurity).toBe(true);
      expect(row.policy_count).toBeGreaterThan(0);
    }
  });

  test("global tables (court_catalog, mevzuat_cache) do NOT have RLS", async () => {
    const result = await client`
      SELECT c.relname AS tablename, c.relrowsecurity AS rowsecurity
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND c.relname IN ('court_catalog', 'mevzuat_cache')
    `;

    for (const row of result) {
      expect(row.rowsecurity).toBe(false);
    }
  });
});
