import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";

let applyCorrection: typeof import("./crud").applyCorrection;
let batchDocumentCommit: typeof import("./crud").batchDocumentCommit;
let batchDocumentImport: typeof import("./crud").batchDocumentImport;
let commitUpload: typeof import("./crud").commitUpload;
let getDocument: typeof import("./crud").getDocument;
let requestUpload: typeof import("./crud").requestUpload;
let reprocessDocument: typeof import("./crud").reprocessDocument;
let processDocument: typeof import("./worker").processDocument;
let LocalStorageAdapter: typeof import("./storage").LocalStorageAdapter;
let setStorageAdapter: typeof import("./storage").setStorageAdapter;

const ADMIN_DB_URL =
  process.env.MIGRATION_DATABASE_URL ?? "postgres://hukukai:hukukai_dev_pw@localhost:5432/hukukai";

const TENANT_A = "00000000-0000-0000-0000-0000000002a1";
const TENANT_B = "00000000-0000-0000-0000-0000000002b2";
const USER_A = "00000000-0000-0000-0000-0000000002a0";
const CLIENT_A = "00000000-0000-0000-0000-0000000002c1";
const MATTER_A = "00000000-0000-0000-0000-0000000002d1";
const RUN_DB_INTEGRATION = process.env.RUN_DB_INTEGRATION === "1";
const describeDbIntegration = RUN_DB_INTEGRATION ? describe : describe.skip;

const actorA = { tenantId: TENANT_A, userId: USER_A };
const storageRoot = mkdtempSync(join(tmpdir(), "hukukai-document-integration-"));

let adminClient: ReturnType<typeof postgres>;

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function makeZip(files: { name: string; data: Uint8Array }[]): Uint8Array {
  const localHeaders: number[] = [];
  const centralDirEntries: number[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.name);
    const data = file.data;
    const localHeaderOffset = offset;
    const localHeader: number[] = [
      0x50,
      0x4b,
      0x03,
      0x04,
      0x14,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      data.length & 0xff,
      (data.length >> 8) & 0xff,
      (data.length >> 16) & 0xff,
      (data.length >> 24) & 0xff,
      data.length & 0xff,
      (data.length >> 8) & 0xff,
      (data.length >> 16) & 0xff,
      (data.length >> 24) & 0xff,
      nameBytes.length & 0xff,
      (nameBytes.length >> 8) & 0xff,
      0x00,
      0x00,
    ];
    localHeader.push(...nameBytes, ...data);
    localHeaders.push(...localHeader);
    offset += localHeader.length;

    const cd: number[] = [
      0x50,
      0x4b,
      0x01,
      0x02,
      0x14,
      0x00,
      0x14,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      data.length & 0xff,
      (data.length >> 8) & 0xff,
      (data.length >> 16) & 0xff,
      (data.length >> 24) & 0xff,
      data.length & 0xff,
      (data.length >> 8) & 0xff,
      (data.length >> 16) & 0xff,
      (data.length >> 24) & 0xff,
      nameBytes.length & 0xff,
      (nameBytes.length >> 8) & 0xff,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      0x00,
      localHeaderOffset & 0xff,
      (localHeaderOffset >> 8) & 0xff,
      (localHeaderOffset >> 16) & 0xff,
      (localHeaderOffset >> 24) & 0xff,
    ];
    cd.push(...nameBytes);
    centralDirEntries.push(...cd);
  }

  const cdOffset = offset;
  const cdSize = centralDirEntries.length;
  const eocd = [
    0x50,
    0x4b,
    0x05,
    0x06,
    0x00,
    0x00,
    0x00,
    0x00,
    files.length & 0xff,
    (files.length >> 8) & 0xff,
    files.length & 0xff,
    (files.length >> 8) & 0xff,
    cdSize & 0xff,
    (cdSize >> 8) & 0xff,
    (cdSize >> 16) & 0xff,
    (cdSize >> 24) & 0xff,
    cdOffset & 0xff,
    (cdOffset >> 8) & 0xff,
    (cdOffset >> 16) & 0xff,
    (cdOffset >> 24) & 0xff,
    0x00,
    0x00,
  ];

  return new Uint8Array([...localHeaders, ...centralDirEntries, ...eocd]);
}

async function cleanupTestData(): Promise<void> {
  await adminClient`DELETE FROM audit_event WHERE tenant_id IN (${TENANT_A}, ${TENANT_B})`;

  for (const tenantId of [TENANT_A, TENANT_B]) {
    await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${tenantId}'`);
      await tx`DELETE FROM document_chunk WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM document_version WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM document WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM job WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM matter WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM client WHERE tenant_id = ${tenantId}`;
      await tx`DELETE FROM app_user WHERE tenant_id = ${tenantId}`;
    });
  }

  await adminClient`DELETE FROM tenant WHERE id IN (${TENANT_A}, ${TENANT_B})`;
}

async function queryAsTenant<T>(tenantId: string, sqlString: string): Promise<T[]> {
  const rows = await adminClient.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${tenantId}'`);
    return tx.unsafe(sqlString);
  });
  return rows as unknown as T[];
}

async function countAuditEvents(tenantId: string, action: string): Promise<number> {
  const rows = await queryAsTenant<{ cnt: number }>(
    tenantId,
    `SELECT count(*) as cnt FROM audit_event WHERE tenant_id = '${tenantId}' AND action = '${action}'`,
  );
  return Number(rows[0].cnt);
}

beforeAll(async () => {
  if (!RUN_DB_INTEGRATION) return;

  const crud = await import("./crud");
  const worker = await import("./worker");
  const storageModule = await import("./storage");
  applyCorrection = crud.applyCorrection;
  batchDocumentCommit = crud.batchDocumentCommit;
  batchDocumentImport = crud.batchDocumentImport;
  commitUpload = crud.commitUpload;
  getDocument = crud.getDocument;
  requestUpload = crud.requestUpload;
  reprocessDocument = crud.reprocessDocument;
  processDocument = worker.processDocument;
  LocalStorageAdapter = storageModule.LocalStorageAdapter;
  setStorageAdapter = storageModule.setStorageAdapter;

  adminClient = postgres(ADMIN_DB_URL, { max: 2, prepare: false });
  setStorageAdapter(new LocalStorageAdapter({ rootDir: storageRoot }));
  await cleanupTestData();

  await adminClient`INSERT INTO tenant (id, name) VALUES (${TENANT_A}, 'Document Tenant A')`;
  await adminClient`INSERT INTO tenant (id, name) VALUES (${TENANT_B}, 'Document Tenant B')`;

  await adminClient.begin(async (tx) => {
    await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
    await tx`
      INSERT INTO app_user (id, tenant_id, email, display_name)
      VALUES (${USER_A}, ${TENANT_A}, 'document-a@test.local', 'Document User A')
    `;
    await tx`
      INSERT INTO client (id, tenant_id, kind, display_name)
      VALUES (${CLIENT_A}, ${TENANT_A}, 'person', 'Document Client')
    `;
    await tx`
      INSERT INTO matter (id, tenant_id, client_id, title, kind)
      VALUES (${MATTER_A}, ${TENANT_A}, ${CLIENT_A}, 'Document Matter', 'litigation')
    `;
  });
});

afterAll(async () => {
  if (RUN_DB_INTEGRATION) {
    await cleanupTestData();
    await adminClient.end();
  }
  rmSync(storageRoot, { recursive: true, force: true });
});

describeDbIntegration("Document upload integration", () => {
  test("requestUpload -> store bytes -> commitUpload creates processing document and job", async () => {
    const bytes = new TextEncoder().encode("Madde 1 - Bu bir test belgesidir.");

    const upload = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "test-belgesi.txt",
      mime: "text/plain",
      byteSize: bytes.byteLength,
    });

    const uploadUrl = new URL(upload.uploadUrl);
    expect(uploadUrl.pathname).toBe("/api/storage.upload");
    expect(upload.storageKey).toStartWith(`${TENANT_A}/`);

    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(upload.storageKey, bytes);

    const commit = await commitUpload(actorA, {
      documentId: upload.documentId,
      sha256: sha256(bytes),
    });

    expect(commit.documentId).toBe(upload.documentId);
    expect(commit.status).toBe("processing");
    expect(commit.deduplicated).toBe(false);
    expect(commit.jobId).toBeTruthy();

    const document = await getDocument(actorA, upload.documentId);
    expect(document.status).toBe("processing");
    expect(document.contentSha256).toBe(sha256(bytes));
    expect(document.processingJobId).toBe(commit.jobId);
    expect(document.storageKey).toBe(upload.storageKey);

    const jobs = await queryAsTenant<{
      id: string;
      kind: string;
      status: string;
      matter_id: string;
    }>(
      TENANT_A,
      `SELECT id, kind, status, matter_id FROM job WHERE tenant_id = '${TENANT_A}' AND id = '${commit.jobId}'`,
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].kind).toBe("document_process");
    expect(jobs[0].status).toBe("queued");
    expect(jobs[0].matter_id).toBe(MATTER_A);

    expect(await countAuditEvents(TENANT_A, "document.requestUpload")).toBe(1);
    expect(await countAuditEvents(TENANT_A, "document.commitUpload")).toBe(1);
  });

  test("commitUpload rejects a sha256 mismatch and leaves document uploaded", async () => {
    const bytes = new TextEncoder().encode("Yanlis hash testi.");

    const upload = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "hash-mismatch.txt",
      mime: "text/plain",
      byteSize: bytes.byteLength,
    });
    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(upload.storageKey, bytes);

    await expect(
      commitUpload(actorA, {
        documentId: upload.documentId,
        sha256: "0".repeat(64),
      }),
    ).rejects.toThrow("sha256 does not match uploaded object");

    const document = await getDocument(actorA, upload.documentId);
    expect(document.status).toBe("uploaded");
    expect(document.processingJobId).toBeUndefined();
  });

  test("re-uploading identical bytes deduplicates to the existing document", async () => {
    const bytes = new TextEncoder().encode("Ayni icerik tekrar yuklendi.");
    const digest = sha256(bytes);

    const first = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "dedup-1.txt",
      mime: "text/plain",
      byteSize: bytes.byteLength,
    });
    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(first.storageKey, bytes);
    const firstCommit = await commitUpload(actorA, {
      documentId: first.documentId,
      sha256: digest,
    });

    const second = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "dedup-2.txt",
      mime: "text/plain",
      byteSize: bytes.byteLength,
    });
    await storage.putBytes(second.storageKey, bytes);
    const secondCommit = await commitUpload(actorA, {
      documentId: second.documentId,
      sha256: digest,
    });

    expect(secondCommit.deduplicated).toBe(true);
    expect(secondCommit.documentId).toBe(first.documentId);
    expect(secondCommit.jobId).toBe(firstCommit.jobId);

    const duplicate = await getDocument(actorA, second.documentId);
    expect(duplicate.status).toBe("quarantined");
    expect(duplicate.contentSha256).toBeUndefined();

    expect(await countAuditEvents(TENANT_A, "document.dedup")).toBe(1);
  });

  test("batch document import and commit isolate per-file failures", async () => {
    const validBytes = new TextEncoder().encode("Toplu import belgesi.");

    const batch = await batchDocumentImport(actorA, {
      matterId: MATTER_A,
      files: [
        {
          filename: "batch-valid.txt",
          mime: "text/plain",
          byteSize: validBytes.byteLength,
        },
        {
          filename: "batch-invalid.exe",
          mime: "application/x-msdownload",
          byteSize: 10,
        },
      ],
    });

    expect(batch.totalFiles).toBe(2);
    expect(batch.successCount).toBe(1);
    expect(batch.failedCount).toBe(1);

    const validSlot = batch.results.find((result) => result.filename === "batch-valid.txt");
    const failedSlot = batch.results.find((result) => result.filename === "batch-invalid.exe");
    expect(validSlot?.status).toBe("pending");
    expect(failedSlot?.status).toBe("failed");

    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    // biome-ignore lint/style/noNonNullAssertion: test assertion
    await storage.putBytes(validSlot!.storageKey, validBytes);

    const commit = await batchDocumentCommit(actorA, {
      batchId: batch.batchId,
      matterId: MATTER_A,
      commits: [
        {
          // biome-ignore lint/style/noNonNullAssertion: test assertion
          documentId: validSlot!.documentId,
          sha256: sha256(validBytes),
        },
        {
          documentId: "550e8400-e29b-41d4-a716-446655440000",
          sha256: "f".repeat(64),
        },
      ],
    });

    expect(commit.totalFiles).toBe(2);
    expect(commit.successCount).toBe(1);
    expect(commit.failedCount).toBe(1);
    expect(
      commit.results.find((result) => result.documentId === validSlot?.documentId)?.status,
    ).toBe("processing");
    expect(
      commit.results.find((result) => result.documentId === "550e8400-e29b-41d4-a716-446655440000")
        ?.status,
    ).toBe("failed");

    // biome-ignore lint/style/noNonNullAssertion: test assertion
    const document = await getDocument(actorA, validSlot!.documentId);
    expect(document.status).toBe("processing");
    expect(document.matterId).toBe(MATTER_A);
    expect(await countAuditEvents(TENANT_A, "document.batchCommit")).toBe(1);
  });

  test("processDocument indexes UDF content and marks meta suggestions needs_review", async () => {
    const contentXml = new TextEncoder().encode(
      `<?xml version="1.0"?><template><content><![CDATA[Madde 1 - UDF meta önerisi olan belge.]]></content></template>`,
    );
    const metaXml = new TextEncoder().encode(
      `<?xml version="1.0"?><meta><property name="caseNo">2026/123</property><property name="referenceCode" value="M-2026-42"/></meta>`,
    );
    const bytes = makeZip([
      { name: "content.xml", data: contentXml },
      { name: "meta.xml", data: metaXml },
    ]);

    const upload = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "udf-meta-suggestion.udf",
      mime: "application/x-udf",
      byteSize: bytes.byteLength,
    });
    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(upload.storageKey, bytes);
    const commit = await commitUpload(actorA, {
      documentId: upload.documentId,
      sha256: sha256(bytes),
    });

    await processDocument(
      {
        jobId: commit.jobId,
        documentId: upload.documentId,
        storageKey: upload.storageKey,
        mimeType: "application/x-udf",
        originalFilename: "udf-meta-suggestion.udf",
        tenantId: TENANT_A,
      },
      { info: () => {}, error: () => {} },
    );

    const document = await getDocument(actorA, upload.documentId);
    expect(document.status).toBe("needs_review");
    expect(document.pageCount).toBe(1);

    const chunks = await queryAsTenant<{ cnt: number }>(
      TENANT_A,
      `SELECT count(*) as cnt FROM document_chunk WHERE tenant_id = '${TENANT_A}' AND document_id = '${upload.documentId}'`,
    );
    expect(Number(chunks[0].cnt)).toBeGreaterThan(0);

    const audits = await queryAsTenant<{ metadata: unknown }>(
      TENANT_A,
      `SELECT metadata FROM audit_event WHERE tenant_id = '${TENANT_A}' AND action = 'document.udfMetaSuggestion' AND resource_id = '${upload.documentId}'`,
    );
    expect(audits).toHaveLength(1);
    expect(JSON.stringify(audits[0].metadata)).toContain("caseNo");
    expect(JSON.stringify(audits[0].metadata)).toContain("referenceCode");
  });

  test("applyCorrection creates a document_version, clears old chunks, and queues reprocessing", async () => {
    const originalBytes = new TextEncoder().encode("OCR kotu metin.");
    const correctedText = "Madde 1 - Manuel olarak düzeltilmiş nihai metin.";

    const upload = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "manual-correction.txt",
      mime: "text/plain",
      byteSize: originalBytes.byteLength,
    });
    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(upload.storageKey, originalBytes);
    await commitUpload(actorA, {
      documentId: upload.documentId,
      sha256: sha256(originalBytes),
    });

    await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`
        INSERT INTO document_chunk
          (tenant_id, document_id, chunk_index, page, text, token_count, low_confidence)
        VALUES
          (${TENANT_A}, ${upload.documentId}, 0, 1, 'old low quality chunk', 4, true)
      `;
      await tx`
        UPDATE document
        SET status = 'needs_review', ocr_confidence = '0.320'
        WHERE id = ${upload.documentId}
      `;
    });

    const correction = await applyCorrection(actorA, {
      documentId: upload.documentId,
      correctedText,
      note: "Reviewed by clerk",
    });

    expect(correction.documentId).toBe(upload.documentId);
    expect(correction.version).toBe(1);
    expect(correction.status).toBe("processing");
    expect(correction.jobId).toBeTruthy();
    expect(correction.contentSha256).toBe(sha256(new TextEncoder().encode(correctedText)));

    const versions = await queryAsTenant<{
      id: string;
      version: number;
      storage_key: string;
      content_sha256: string;
      note: string;
    }>(
      TENANT_A,
      `SELECT id, version, storage_key, content_sha256, note FROM document_version WHERE tenant_id = '${TENANT_A}' AND document_id = '${upload.documentId}'`,
    );
    expect(versions).toHaveLength(1);
    expect(versions[0].id).toBe(correction.versionId);
    expect(versions[0].version).toBe(1);
    expect(versions[0].note).toBe("Reviewed by clerk");

    const storedCorrection = new TextDecoder().decode(
      await storage.getBytes(versions[0].storage_key),
    );
    expect(storedCorrection).toBe(correctedText);

    const oldChunks = await queryAsTenant<{ cnt: number }>(
      TENANT_A,
      `SELECT count(*) as cnt FROM document_chunk WHERE tenant_id = '${TENANT_A}' AND document_id = '${upload.documentId}'`,
    );
    expect(Number(oldChunks[0].cnt)).toBe(0);

    const document = await getDocument(actorA, upload.documentId);
    expect(document.status).toBe("processing");
    expect(document.storageKey).toBe(versions[0].storage_key);
    expect(document.contentSha256).toBe(correction.contentSha256);
    expect(document.ocrConfidence).toBeUndefined();
    expect(document.processingJobId).toBe(correction.jobId);

    const jobs = await queryAsTenant<{ id: string; kind: string; status: string }>(
      TENANT_A,
      `SELECT id, kind, status FROM job WHERE tenant_id = '${TENANT_A}' AND id = '${correction.jobId}'`,
    );
    expect(jobs).toHaveLength(1);
    expect(jobs[0].kind).toBe("document_process");
    expect(jobs[0].status).toBe("queued");
    expect(await countAuditEvents(TENANT_A, "document.applyCorrection")).toBe(1);
  });

  test("reprocessDocument snapshots the current document and queues a fresh job", async () => {
    const bytes = new TextEncoder().encode("Reprocess edilecek belge.");
    const digest = sha256(bytes);

    const upload = await requestUpload(actorA, {
      matterId: MATTER_A,
      filename: "reprocess.txt",
      mime: "text/plain",
      byteSize: bytes.byteLength,
    });
    const storage = new LocalStorageAdapter({ rootDir: storageRoot });
    await storage.putBytes(upload.storageKey, bytes);
    await commitUpload(actorA, {
      documentId: upload.documentId,
      sha256: digest,
    });

    await adminClient.begin(async (tx) => {
      await tx.unsafe(`set local app.current_tenant = '${TENANT_A}'`);
      await tx`
        INSERT INTO document_chunk
          (tenant_id, document_id, chunk_index, page, text, token_count)
        VALUES
          (${TENANT_A}, ${upload.documentId}, 0, 1, 'stale chunk', 2)
      `;
      await tx`
        UPDATE document
        SET status = 'ready', page_count = 1
        WHERE id = ${upload.documentId}
      `;
    });

    const reprocess = await reprocessDocument(actorA, {
      documentId: upload.documentId,
      note: "Try a better OCR setting",
    });

    expect(reprocess.documentId).toBe(upload.documentId);
    expect(reprocess.version).toBe(1);
    expect(reprocess.status).toBe("processing");
    expect(reprocess.jobId).toBeTruthy();

    const versions = await queryAsTenant<{
      id: string;
      version: number;
      storage_key: string;
      content_sha256: string;
      note: string;
    }>(
      TENANT_A,
      `SELECT id, version, storage_key, content_sha256, note FROM document_version WHERE tenant_id = '${TENANT_A}' AND document_id = '${upload.documentId}'`,
    );
    expect(versions).toHaveLength(1);
    expect(versions[0].id).toBe(reprocess.versionId);
    expect(versions[0].storage_key).toBe(upload.storageKey);
    expect(versions[0].content_sha256).toBe(digest);
    expect(versions[0].note).toBe("Try a better OCR setting");

    const oldChunks = await queryAsTenant<{ cnt: number }>(
      TENANT_A,
      `SELECT count(*) as cnt FROM document_chunk WHERE tenant_id = '${TENANT_A}' AND document_id = '${upload.documentId}'`,
    );
    expect(Number(oldChunks[0].cnt)).toBe(0);

    const document = await getDocument(actorA, upload.documentId);
    expect(document.status).toBe("processing");
    expect(document.processingJobId).toBe(reprocess.jobId);

    expect(await countAuditEvents(TENANT_A, "document.reprocess")).toBe(1);
  });
});
