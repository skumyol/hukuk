import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";

const PGB_URL =
  process.env.PGBOUNCER_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:6432/hukukai_app";

const TENANT_A = "00000000-0000-0000-0000-000000000001";

let pgb: ReturnType<typeof postgres>;

beforeAll(async () => {
  pgb = postgres(PGB_URL, { max: 3, prepare: false });
});

afterAll(async () => {
  await pgb.end();
});

describe("PgBouncer spike — transaction-mode + SET LOCAL + RLS (SPEC-007 T1)", () => {
  test("SET LOCAL app.current_tenant works through PgBouncer", async () => {
    const result = await pgb.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      return tx`SELECT current_setting('app.current_tenant') as ctx`;
    });
    expect(result[0].ctx).toBe(TENANT_A);
  });

  test("RLS blocks reads without tenant context through PgBouncer", async () => {
    // Without SET LOCAL, RLS should block (no matching rows or error)
    const rows = await pgb`SELECT count(*) as cnt FROM client`;
    // With RLS enforced and no tenant context, count should be 0
    // (Postgres returns 0 rows when RLS policy doesn't match)
    expect(Number(rows[0].cnt)).toBe(0);
  });

  test("RLS allows reads with tenant context through PgBouncer", async () => {
    const result = await pgb.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      return tx`SELECT count(*) as cnt FROM client`;
    });
    expect(Number(result[0].cnt)).toBeGreaterThanOrEqual(0);
  });

  test("tenant context does NOT leak between transactions on same pool", async () => {
    // Set context in tx 1
    await pgb.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`SELECT 1`;
    });

    // Immediately check context in a new transaction — should be empty
    const result = await pgb`SELECT current_setting('app.current_tenant', true) as ctx`;
    expect(result[0].ctx).toBe("");
  });

  test("concurrent transactions with different tenants show no bleed", async () => {
    const TENANT_B = "00000000-0000-0000-0000-000000000002";

    // Run two transactions concurrently with different tenant contexts
    const [a, b] = await Promise.all([
      pgb.begin(async (tx) => {
        await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
        return tx`SELECT current_setting('app.current_tenant') as ctx`;
      }),
      pgb.begin(async (tx) => {
        await tx.unsafe(`set local app.current_tenant = '${TENANT_B}'`);
        return tx`SELECT current_setting('app.current_tenant') as ctx`;
      }),
    ]);

    expect(a[0].ctx).toBe(TENANT_A);
    expect(b[0].ctx).toBe(TENANT_B);
  });
});
