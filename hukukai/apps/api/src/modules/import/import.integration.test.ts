import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import postgres from "postgres";
import { parseCsv, validateImportRow } from "./parser";

const ADMIN_DB_URL =
  process.env.MIGRATION_DATABASE_URL ?? "postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai";

const TENANT_A = "00000000-0000-0000-0000-0000000000a1";
const TENANT_B = "00000000-0000-0000-0000-0000000000b2";
const USER_A = "00000000-0000-0000-0000-0000000000a0";
const MISSING_CLIENT_ID = "550e8400-e29b-41d4-a716-446655440999";
const RUN_DB_INTEGRATION = process.env.RUN_DB_INTEGRATION === "1";
const describeDbIntegration = RUN_DB_INTEGRATION ? describe : describe.skip;
const RUN_ID = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const actorA = { tenantId: TENANT_A, userId: USER_A };

let adminClient: ReturnType<typeof postgres>;
let commitImport: typeof import("./crud").commitImport;
let previewImport: typeof import("./crud").previewImport;
let processImportJob: typeof import("./crud").processImportJob;

async function cleanupTestData(): Promise<void> {
  await adminClient`DELETE FROM audit_event WHERE tenant_id IN (${TENANT_A}, ${TENANT_B})`;

  for (const tid of [TENANT_A, TENANT_B]) {
    await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${tid}'`);
      await tx`DELETE FROM deadline WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM party WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM matter WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM client WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM job WHERE tenant_id = ${tid}`;
      await tx`DELETE FROM app_user WHERE tenant_id = ${tid}`;
    });
  }

  await adminClient`DELETE FROM tenant WHERE id IN (${TENANT_A}, ${TENANT_B})`;
}

beforeAll(async () => {
  if (!RUN_DB_INTEGRATION) return;

  const crud = await import("./crud");
  commitImport = crud.commitImport;
  previewImport = crud.previewImport;
  processImportJob = crud.processImportJob;

  adminClient = postgres(ADMIN_DB_URL, { max: 2, prepare: false });
  await cleanupTestData();

  // Seed tenants
  await adminClient`INSERT INTO tenant (id, name) VALUES (${TENANT_A}, 'Import Tenant A') ON CONFLICT DO NOTHING`;
  await adminClient`INSERT INTO tenant (id, name) VALUES (${TENANT_B}, 'Import Tenant B') ON CONFLICT DO NOTHING`;

  // Seed user under tenant A
  await adminClient.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
    await tx`
      INSERT INTO app_user (id, tenant_id, email, display_name)
      VALUES (${USER_A}, ${TENANT_A}, 'import-a@test.local', 'Import User A')
      ON CONFLICT DO NOTHING
    `;
  });
});

afterAll(async () => {
  if (!RUN_DB_INTEGRATION) return;

  await cleanupTestData();
  await adminClient.end();
});

// Helper: query rows under tenant context via admin connection
async function queryAsTenant<T>(tenantId: string, sqlString: string): Promise<T[]> {
  const rows = await adminClient.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${tenantId}'`);
    return tx.unsafe(sqlString);
  });
  return rows as unknown as T[];
}

// Helper: count audit events for a tenant
async function countAuditEvents(tenantId: string, action?: string): Promise<number> {
  const rows = await queryAsTenant<{ cnt: number }>(
    tenantId,
    action
      ? `SELECT count(*) as cnt FROM audit_event WHERE action = '${action}'`
      : `SELECT count(*) as cnt FROM audit_event`,
  );
  return Number(rows[0].cnt);
}

// Helper: get all rows of a table for a tenant
async function getRows<T>(tenantId: string, table: string): Promise<T[]> {
  return queryAsTenant<T>(
    tenantId,
    `SELECT * FROM ${table} WHERE tenant_id = '${tenantId}' ORDER BY created_at`,
  );
}

// --- CSV fixtures ---

const ACME_NAME = `Acme Corp ${RUN_ID}`;
const AHMET_NAME = `Ahmet Yilmaz ${RUN_ID}`;
const DEDUP_NAME = `Dedup Corp ${RUN_ID}`;
const CHAIN_CLIENT_NAME = `Chain Test Client ${RUN_ID}`;
const DIVORCE_TITLE = `Divorce Case ${RUN_ID}`;
const CONTRACT_TITLE = `Contract Review ${RUN_ID}`;

const CLIENT_CSV = `kind,displayName,vkn,email,phone
organization,${ACME_NAME},,info@acme.test,+905551234567
person,${AHMET_NAME},,ahmet@test.test,+905559876543`;

// We'll set the real client ID dynamically
function matterCsv(clientId: string): string {
  return `clientId,title,kind,referenceCode
${clientId},${DIVORCE_TITLE},litigation,${RUN_ID}/001
${clientId},${CONTRACT_TITLE},advisory,${RUN_ID}/002`;
}

const PARTY_CSV = `matterId,role,displayName,isClient
{MATTER_ID},davaci,Ahmet Yilmaz ${RUN_ID},true
{MATTER_ID},davali,Ayse Yilmaz ${RUN_ID},false`;

const DEADLINE_CSV = `matterId,label,dueAt,source
{MATTER_ID},Istinaf,2026-07-01,manual
{MATTER_ID},Karar,2026-08-15,uyap`;

// --- Tests ---

describeDbIntegration("CSV import integration — preview", () => {
  test("preview valid client CSV shows creates with no errors", async () => {
    const result = await previewImport(actorA, {
      entity: "client",
      csvData: CLIENT_CSV,
    });

    expect(result.totalRows).toBe(2);
    expect(result.creates).toBe(2);
    expect(result.errors).toBe(0);
    expect(result.previewToken).toBeTruthy();
  });

  test("preview valid matter CSV (with real clientId) shows creates", async () => {
    // First create a client to reference
    const clientId = await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      const [row] = await tx`
        INSERT INTO client (tenant_id, kind, display_name, vkn)
        VALUES (${TENANT_A}, 'organization', 'Preview Corp', '0123456789')
        RETURNING id
      `;
      return row.id as string;
    });

    const result = await previewImport(actorA, {
      entity: "matter",
      csvData: matterCsv(clientId),
    });

    expect(result.totalRows).toBe(2);
    expect(result.creates).toBe(2);
    expect(result.errors).toBe(0);

    // Cleanup
    await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`DELETE FROM client WHERE id = ${clientId}`;
    });
  });

  test("preview rejects malformed UUID in matter CSV", async () => {
    const result = await previewImport(actorA, {
      entity: "matter",
      csvData: `clientId,title,kind
not-a-uuid,Test Case,litigation`,
    });

    expect(result.errors).toBe(1);
    expect(result.errorRows[0].reason).toContain("clientId must be a valid UUID");
  });
});

describeDbIntegration("CSV import integration — commit + process", () => {
  test("full client import: preview → commit → process → rows exist in tenant A only", async () => {
    // 1. Preview
    const preview = await previewImport(actorA, {
      entity: "client",
      csvData: CLIENT_CSV,
    });
    expect(preview.creates).toBe(2);

    // 2. Commit (enqueues job)
    const commit = await commitImport(actorA, {
      entity: "client",
      csvData: CLIENT_CSV,
      idempotencyKey: `test-client-import-${Date.now()}`,
      previewToken: preview.previewToken,
    });
    expect(commit.jobId).toBeTruthy();
    expect(commit.status).toBe("queued");

    // 3. Process the job directly (bypassing Graphile worker)
    await processImportJob(actorA, commit.jobId, {
      entity: "client",
      csvData: CLIENT_CSV,
      idempotencyKey: `test-client-import-${Date.now()}`,
      previewToken: preview.previewToken,
    });

    // 4. Assert rows exist in tenant A
    const rowsA = await getRows<{ display_name: string; vkn: string | null }>(TENANT_A, "client");
    const acme = rowsA.find((r) => r.display_name === ACME_NAME);
    const ahmet = rowsA.find((r) => r.display_name === AHMET_NAME);
    expect(acme).toBeDefined();
    expect(acme?.vkn).toBeNull();
    expect(ahmet).toBeDefined();

    // 5. Assert rows do NOT exist in tenant B
    const rowsB = await getRows<{ display_name: string }>(TENANT_B, "client");
    expect(rowsB.find((r) => r.display_name === ACME_NAME)).toBeUndefined();
    expect(rowsB.find((r) => r.display_name === AHMET_NAME)).toBeUndefined();
  });

  test("audit events are written for import.commit and import.complete", async () => {
    const commitEvents = await countAuditEvents(TENANT_A, "import.commit");
    const completeEvents = await countAuditEvents(TENANT_A, "import.complete");
    expect(commitEvents).toBeGreaterThan(0);
    expect(completeEvents).toBeGreaterThan(0);
  });

  test("duplicate re-run updates instead of duplicating", async () => {
    const csvData = `kind,displayName,vkn
organization,${DEDUP_NAME},0123456789`;

    // First import
    const preview1 = await previewImport(actorA, {
      entity: "client",
      csvData,
    });
    const commit1 = await commitImport(actorA, {
      entity: "client",
      csvData,
      idempotencyKey: `dedup-test-1-${Date.now()}`,
      previewToken: preview1.previewToken,
    });
    await processImportJob(actorA, commit1.jobId, {
      entity: "client",
      csvData,
      idempotencyKey: `dedup-test-1-${Date.now()}`,
      previewToken: preview1.previewToken,
    });

    // Count rows after first import
    const rowsAfter1 = await getRows<{ display_name: string }>(TENANT_A, "client");
    const dedupCount1 = rowsAfter1.filter((r) => r.display_name === DEDUP_NAME).length;
    expect(dedupCount1).toBe(1);

    // Second import with same data (should update, not create)
    const preview2 = await previewImport(actorA, {
      entity: "client",
      csvData,
    });
    expect(preview2.updates).toBe(1);
    expect(preview2.creates).toBe(0);

    const commit2 = await commitImport(actorA, {
      entity: "client",
      csvData,
      idempotencyKey: `dedup-test-2-${Date.now()}`,
      previewToken: preview2.previewToken,
    });
    await processImportJob(actorA, commit2.jobId, {
      entity: "client",
      csvData,
      idempotencyKey: `dedup-test-2-${Date.now()}`,
      previewToken: preview2.previewToken,
    });

    // Count rows after second import — should still be 1
    const rowsAfter2 = await getRows<{ display_name: string }>(TENANT_A, "client");
    const dedupCount2 = rowsAfter2.filter((r) => r.display_name === DEDUP_NAME).length;
    expect(dedupCount2).toBe(1);
  });

  test("invalid FK rows fail cleanly (non-existent clientId)", async () => {
    const csvData = `clientId,title,kind
${MISSING_CLIENT_ID},Ghost Case,litigation`;

    const preview = await previewImport(actorA, {
      entity: "matter",
      csvData,
    });

    // Preview should pass validation (UUID is well-formed)
    expect(preview.errors).toBe(0);
    expect(preview.creates).toBe(1);

    // Commit
    const commit = await commitImport(actorA, {
      entity: "matter",
      csvData,
      idempotencyKey: `fk-fail-test-${Date.now()}`,
      previewToken: preview.previewToken,
    });

    // Process should fail with NOT_FOUND for client
    await expect(
      processImportJob(actorA, commit.jobId, {
        entity: "matter",
        csvData,
        idempotencyKey: `fk-fail-test-${Date.now()}`,
        previewToken: preview.previewToken,
      }),
    ).rejects.toThrow();

    // Assert no matter row was created
    const matters = await getRows<{ title: string }>(TENANT_A, "matter");
    expect(matters.find((m) => m.title === "Ghost Case")).toBeUndefined();
  });

  test("full matter + party + deadline chain import", async () => {
    // First ensure we have a client
    const clientId = await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      const [row] = await tx`
        INSERT INTO client (tenant_id, kind, display_name)
        VALUES (${TENANT_A}, 'person', ${CHAIN_CLIENT_NAME})
        RETURNING id
      `;
      return row.id as string;
    });

    // Import matter
    const matterCsvData = matterCsv(clientId);
    const matterPreview = await previewImport(actorA, {
      entity: "matter",
      csvData: matterCsvData,
    });
    const matterCommit = await commitImport(actorA, {
      entity: "matter",
      csvData: matterCsvData,
      idempotencyKey: `chain-matter-${Date.now()}`,
      previewToken: matterPreview.previewToken,
    });
    await processImportJob(actorA, matterCommit.jobId, {
      entity: "matter",
      csvData: matterCsvData,
      idempotencyKey: `chain-matter-${Date.now()}`,
      previewToken: matterPreview.previewToken,
    });

    // Get the matter ID
    const matters = await getRows<{ id: string; title: string }>(TENANT_A, "matter");
    const divorceMatter = matters.find((m) => m.title === DIVORCE_TITLE);
    expect(divorceMatter).toBeDefined();
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    const matterId = divorceMatter!.id;

    // Import party referencing the matter
    const partyCsvData = PARTY_CSV.replaceAll("{MATTER_ID}", matterId);
    const partyPreview = await previewImport(actorA, {
      entity: "party",
      csvData: partyCsvData,
    });
    expect(partyPreview.errors).toBe(0);

    const partyCommit = await commitImport(actorA, {
      entity: "party",
      csvData: partyCsvData,
      idempotencyKey: `chain-party-${Date.now()}`,
      previewToken: partyPreview.previewToken,
    });
    await processImportJob(actorA, partyCommit.jobId, {
      entity: "party",
      csvData: partyCsvData,
      idempotencyKey: `chain-party-${Date.now()}`,
      previewToken: partyPreview.previewToken,
    });

    // Assert parties exist
    const parties = await getRows<{ display_name: string; role: string }>(TENANT_A, "party");
    expect(parties.find((p) => p.display_name === `Ahmet Yilmaz ${RUN_ID}`)).toBeDefined();
    expect(parties.find((p) => p.display_name === `Ayse Yilmaz ${RUN_ID}`)).toBeDefined();

    // Import deadline referencing the matter
    const deadlineCsvData = DEADLINE_CSV.replaceAll("{MATTER_ID}", matterId);
    const deadlinePreview = await previewImport(actorA, {
      entity: "deadline",
      csvData: deadlineCsvData,
    });
    expect(deadlinePreview.errors).toBe(0);

    const deadlineCommit = await commitImport(actorA, {
      entity: "deadline",
      csvData: deadlineCsvData,
      idempotencyKey: `chain-deadline-${Date.now()}`,
      previewToken: deadlinePreview.previewToken,
    });
    await processImportJob(actorA, deadlineCommit.jobId, {
      entity: "deadline",
      csvData: deadlineCsvData,
      idempotencyKey: `chain-deadline-${Date.now()}`,
      previewToken: deadlinePreview.previewToken,
    });

    // Assert deadlines exist
    const deadlines = await getRows<{ label: string; source: string }>(TENANT_A, "deadline");
    expect(deadlines.find((d) => d.label === "Istinaf")).toBeDefined();
    expect(deadlines.find((d) => d.label === "Karar")).toBeDefined();
  });
});

describe("CSV import integration — parseCsv and validateImportRow", () => {
  test("parseCsv handles standard CSV with headers", () => {
    const result = parseCsv("a,b,c\n1,2,3\n4,5,6");
    expect(result.headers).toEqual(["a", "b", "c"]);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toEqual({ a: "1", b: "2", c: "3" });
  });

  test("validateImportRow rejects invalid party references", () => {
    const errors = validateImportRow("party", {
      matterId: "not-a-uuid",
      clientId: "also-not-uuid",
      role: "davaci",
      displayName: "Test Party",
    });
    expect(errors).toContain("matterId must be a valid UUID");
    expect(errors).toContain("clientId must be a valid UUID");
  });

  test("validateImportRow rejects invalid deadline references", () => {
    const errors = validateImportRow("deadline", {
      matterId: "bad-id",
      label: "Test Deadline",
      dueAt: "2026-07-01",
    });
    expect(errors).toContain("matterId must be a valid UUID");
  });
});
