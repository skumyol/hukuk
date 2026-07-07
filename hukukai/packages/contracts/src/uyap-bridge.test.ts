import { describe, expect, test } from "bun:test";
import {
  bridgeCommandSchema,
  bridgeEventSchema,
  bridgePairMessageSchema,
  commandNameEnum,
  helperJobEventRequestSchema,
  helperSessionRegisterRequestSchema,
  nativeHelperCapabilityEnum,
  pairingVerifyRequestSchema,
  tebligatMetadataSchema,
  uetsIngestRequestSchema,
  uyapArtifactPromoteRequestSchema,
  uyapJobCreateRequestSchema,
  uyapJobListRequestSchema,
  uyapSyncReviewListRequestSchema,
  uyapSyncReviewRequestSchema,
  uyapSyncReviewResolveRequestSchema,
} from "./schemas";

describe("SPEC-003 bridge schemas", () => {
  test("commandNameEnum covers all SPEC-003 §8 commands", () => {
    const expected = [
      "uyap.openSession",
      "uyap.queryFile",
      "uyap.listSafahat",
      "uyap.downloadDocument",
      "uyap.prepareSend",
      "uyap.confirmSend",
      "uets.scanInbox",
      "uets.fetchTebligat",
      "sign.eimza",
      "sign.mobil",
      "files.pick",
      "files.hash",
      "ocr.extract",
      "ai.localDraft",
    ];
    for (const cmd of expected) {
      expect(commandNameEnum.safeParse(cmd).success).toBe(true);
    }
  });

  test("nativeHelperCapabilityEnum covers all capabilities", () => {
    const expected = [
      "uyap.portalAssist",
      "uyap.documentSend",
      "uets.ingest",
      "signature.handoff",
      "localFiles.pickAndHash",
      "ocr.localExtract",
      "ai.localDrafting",
    ];
    for (const cap of expected) {
      expect(nativeHelperCapabilityEnum.safeParse(cap).success).toBe(true);
    }
  });

  test("bridgeCommandSchema validates a valid command", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      sessionKey: "abc123",
      id: "cmd-1",
      jobId: "job-1",
      name: "uyap.queryFile",
      params: { esasNo: "2024/1234" },
    });
    expect(result.success).toBe(true);
  });

  test("bridgeCommandSchema rejects unknown command name", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      sessionKey: "abc123",
      id: "cmd-1",
      name: "uyap.invalidCommand",
      params: {},
    });
    expect(result.success).toBe(false);
  });

  test("bridgeCommandSchema rejects missing sessionKey", () => {
    const result = bridgeCommandSchema.safeParse({
      type: "command",
      id: "cmd-1",
      name: "uyap.queryFile",
      params: {},
    });
    expect(result.success).toBe(false);
  });

  test("bridgePairMessageSchema validates pair message", () => {
    const result = bridgePairMessageSchema.safeParse({
      type: "pair",
      token: "some-token",
      webAppVersion: "1.0.0",
    });
    expect(result.success).toBe(true);
  });

  test("bridgeEventSchema validates all event types", () => {
    expect(
      bridgeEventSchema.safeParse({ type: "ack", id: "cmd-1" }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "progress",
        id: "cmd-1",
        pct: 50,
        message: "Working...",
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "needs_confirmation",
        id: "cmd-1",
        jobId: "job-1",
        summary: "Send document",
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "result",
        id: "cmd-1",
        data: { status: "ok" },
      }).success,
    ).toBe(true);
    expect(
      bridgeEventSchema.safeParse({
        type: "error",
        id: "cmd-1",
        code: "INTERNAL",
        reason: "Something went wrong",
        retryable: false,
      }).success,
    ).toBe(true);
  });

  test("bridgeEventSchema rejects missing retryable on error", () => {
    const result = bridgeEventSchema.safeParse({
      type: "error",
      id: "cmd-1",
      code: "INTERNAL",
      reason: "fail",
    });
    expect(result.success).toBe(false);
  });

  test("pairingVerifyRequestSchema requires token", () => {
    expect(pairingVerifyRequestSchema.safeParse({ token: "abc" }).success).toBe(true);
    expect(pairingVerifyRequestSchema.safeParse({}).success).toBe(false);
  });

  test("helperSessionRegisterRequestSchema validates", () => {
    expect(
      helperSessionRegisterRequestSchema.safeParse({
        pairingId: "pid-1",
        sessionKey: "sk-1",
        helperVersion: "0.3.0",
        capabilities: ["uyap.portalAssist"],
      }).success,
    ).toBe(true);
  });

  test("helperJobEventRequestSchema validates with valid event", () => {
    expect(
      helperJobEventRequestSchema.safeParse({
        jobId: "550e8400-e29b-41d4-a716-446655440000",
        sessionKey: "sk-1",
        event: { type: "ack", id: "cmd-1" },
      }).success,
    ).toBe(true);
  });

  test("uyapJobCreateRequestSchema validates", () => {
    expect(
      uyapJobCreateRequestSchema.safeParse({
        kind: "uyap_query",
        command: "uyap.queryFile",
        params: { esasNo: "2024/1234" },
      }).success,
    ).toBe(true);
  });

  test("uyapJobCreateRequestSchema rejects invalid kind", () => {
    expect(
      uyapJobCreateRequestSchema.safeParse({
        kind: "invalid_kind",
        command: "uyap.queryFile",
        params: {},
      }).success,
    ).toBe(false);
  });

  test("uyapJobListRequestSchema validates with filters", () => {
    expect(
      uyapJobListRequestSchema.safeParse({
        status: "awaiting_user",
        kind: "uyap_query",
      }).success,
    ).toBe(true);
  });

  test("uyapJobCreateRequestSchema accepts uets_ingest kind", () => {
    expect(
      uyapJobCreateRequestSchema.safeParse({
        kind: "uets_ingest",
        command: "uets.scanInbox",
        params: {},
      }).success,
    ).toBe(true);
  });
});

describe("SPEC-003 §10 — UETS tebligat schemas", () => {
  const validTebligat = {
    tebligatId: "UETS-2025-0001",
    tebligatEvragiId: "TEV-001",
    gonderen: "Ankara 2. Asliye Hukuk Mahkemesi",
    alici: "Av. Ahmet Örnek",
    tebligatTarihi: "2025-01-15",
    tebligatTuru: "Tebligat Kararı",
    durum: "okunmadi",
    dosyaNo: "2025/123",
    esasNo: "2025/456",
    mahkeme: "Ankara 2. Asliye Hukuk",
    ozet: "Davaya cevap süresi tebliği",
  };

  test("tebligatMetadataSchema validates a complete tebligat", () => {
    expect(tebligatMetadataSchema.safeParse(validTebligat).success).toBe(true);
  });

  test("tebligatMetadataSchema validates with minimal fields", () => {
    expect(
      tebligatMetadataSchema.safeParse({
        tebligatId: "UETS-001",
        tebligatEvragiId: "TEV-001",
        gonderen: "Mahkeme",
        alici: "Avukat",
        tebligatTarihi: "2025-01-15",
        tebligatTuru: "Karar",
        durum: "okundu",
      }).success,
    ).toBe(true);
  });

  test("tebligatMetadataSchema rejects invalid durum", () => {
    expect(
      tebligatMetadataSchema.safeParse({
        ...validTebligat,
        durum: "invalid",
      }).success,
    ).toBe(false);
  });

  test("tebligatMetadataSchema rejects missing required tebligatId", () => {
    const { tebligatId: _, ...missing } = validTebligat;
    expect(tebligatMetadataSchema.safeParse(missing).success).toBe(false);
  });

  test("uetsIngestRequestSchema validates a complete request", () => {
    expect(
      uetsIngestRequestSchema.safeParse({
        jobId: "550e8400-e29b-41d4-a716-446655440000",
        sessionKey: "sk-test-123",
        tebligat: validTebligat,
        matterId: "550e8400-e29b-41d4-a716-446655440001",
        pdfSha256: "0".repeat(64),
        pdfByteSize: 1024,
      }).success,
    ).toBe(true);
  });

  test("uetsIngestRequestSchema rejects invalid sha256 length", () => {
    expect(
      uetsIngestRequestSchema.safeParse({
        jobId: "550e8400-e29b-41d4-a716-446655440000",
        sessionKey: "sk-test-123",
        tebligat: validTebligat,
        pdfSha256: "tooshort",
        pdfByteSize: 1024,
      }).success,
    ).toBe(false);
  });

  test("uetsIngestRequestSchema rejects non-UUID jobId", () => {
    expect(
      uetsIngestRequestSchema.safeParse({
        jobId: "not-a-uuid",
        sessionKey: "sk-test-123",
        tebligat: validTebligat,
        pdfSha256: "0".repeat(64),
        pdfByteSize: 1024,
      }).success,
    ).toBe(false);
  });

  test("uetsIngestRequestSchema rejects zero byteSize", () => {
    expect(
      uetsIngestRequestSchema.safeParse({
        jobId: "550e8400-e29b-41d4-a716-446655440000",
        sessionKey: "sk-test-123",
        tebligat: validTebligat,
        pdfSha256: "0".repeat(64),
        pdfByteSize: 0,
      }).success,
    ).toBe(false);
  });

  test("uyapArtifactPromoteRequestSchema validates artifact promotion", () => {
    expect(
      uyapArtifactPromoteRequestSchema.safeParse({
        artifactId: "550e8400-e29b-41d4-a716-446655440000",
        matterId: "550e8400-e29b-41d4-a716-446655440001",
        originalFilename: "uyap-belge.pdf",
        contentSha256: "a".repeat(64),
        byteSize: 2048,
      }).success,
    ).toBe(true);
  });

  test("uyapArtifactPromoteRequestSchema rejects invalid sha256", () => {
    expect(
      uyapArtifactPromoteRequestSchema.safeParse({
        artifactId: "550e8400-e29b-41d4-a716-446655440000",
        matterId: "550e8400-e29b-41d4-a716-446655440001",
        contentSha256: "bad",
      }).success,
    ).toBe(false);
  });
});

describe("SPEC-003 §4 — UYAP sync review schemas", () => {
  const snapshot = {
    source: "UYAP",
    pageType: "case_detail",
    url: "https://avukat.uyap.gov.tr/dosya/detay/2024/123",
    capturedAt: "2026-07-07T12:00:00.000Z",
    visibleTextBlocks: [
      { label: "Esas No", value: "2024/123 E." },
      { label: "Mahkeme", value: "İstanbul 5. Asliye Hukuk Mahkemesi" },
    ],
    tables: [
      {
        title: "Duruşmalar",
        headers: ["Tarih", "Saat"],
        rows: [["2026-08-01", "09:30"]],
      },
    ],
  };

  test("uyapSyncReviewRequestSchema validates extension snapshots", () => {
    expect(
      uyapSyncReviewRequestSchema.safeParse({
        matterId: "550e8400-e29b-41d4-a716-446655440000",
        snapshot,
      }).success,
    ).toBe(true);
  });

  test("uyapSyncReviewListRequestSchema validates status filters and coerces limit", () => {
    const parsed = uyapSyncReviewListRequestSchema.safeParse({
      status: "pending_review",
      limit: "10",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) expect(parsed.data.limit).toBe(10);
  });

  test("uyapSyncReviewResolveRequestSchema requires reviewId or snapshot", () => {
    expect(
      uyapSyncReviewResolveRequestSchema.safeParse({ reviewId: "review-1" }).success,
    ).toBe(true);
    expect(uyapSyncReviewResolveRequestSchema.safeParse({}).success).toBe(false);
  });
});
