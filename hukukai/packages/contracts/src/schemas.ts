import { z } from "zod";

// SPEC-002 §4 — Error codes
export const errorCodeEnum = z.enum([
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "VALIDATION_ERROR",
  "CONFLICT",
  "RATE_LIMITED",
  "INTERNAL",
]);

// SPEC-002 §6 — Common types
export const uuidSchema = z.string().uuid();
export const isoDateTimeSchema = z.string().datetime();
export const cursorSchema = z.string().optional();

export const listParamsSchema = z.object({
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(100).optional(),
  q: z.string().optional(),
});

export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
    total: z.number().int().optional(),
  });

// SPEC-006 — Auth
export const loginRequestSchema = z.object({
  kratosSessionToken: z.string().min(1),
  provision: z.boolean().optional(),
  displayName: z.string().optional(),
});

export const refreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
});

export const logoutRequestSchema = z.object({
  refreshToken: z.string().optional(),
});

// SPEC-002 §7.2 — Clients
export const clientCreateRequestSchema = z.object({
  kind: z.enum(["person", "organization"]),
  displayName: z.string().min(1),
  vkn: z.string().optional(),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
  notes: z.string().optional(),
});

export const clientListRequestSchema = listParamsSchema;

// SPEC-002 §7.3 — Matters
export const matterCreateRequestSchema = z.object({
  clientId: uuidSchema,
  title: z.string().min(1),
  kind: z.enum(["litigation", "advisory", "mediation", "enforcement"]),
  referenceCode: z.string().optional(),
  ownerUserId: uuidSchema.optional(),
  openedOn: z.string().optional(),
});

export const matterListRequestSchema = listParamsSchema.extend({
  status: z.enum(["open", "waiting", "closed", "archived"]).optional(),
  ownerUserId: uuidSchema.optional(),
  kind: z.enum(["litigation", "advisory", "mediation", "enforcement"]).optional(),
});

export const matterUpdateRequestSchema = z.object({
  id: uuidSchema,
  title: z.string().optional(),
  status: z.enum(["open", "waiting", "closed", "archived"]).optional(),
  ownerUserId: uuidSchema.nullable().optional(),
  referenceCode: z.string().nullable().optional(),
});

// SPEC-002 §7.4 — Parties
export const partyAddRequestSchema = z.object({
  matterId: uuidSchema,
  role: z.enum(["davaci", "davali", "vekil", "muvekkil", "ucuncu_kisi", "tanik", "bilirkisi"]),
  displayName: z.string().min(1),
  isClient: z.boolean().optional(),
  clientId: uuidSchema.optional(),
  vkn: z.string().optional(),
  contact: z.string().optional(),
});

export const partyListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  role: z
    .enum(["davaci", "davali", "vekil", "muvekkil", "ucuncu_kisi", "tanik", "bilirkisi"])
    .optional(),
  clientId: uuidSchema.optional(),
});

// SPEC-002 §7.5 — Court files
export const courtFileAddRequestSchema = z.object({
  matterId: uuidSchema,
  esasNo: z.string().optional(),
  kararNo: z.string().optional(),
  courtName: z.string().optional(),
  courtUnit: z.string().optional(),
  branch: z
    .enum([
      "hukuk",
      "ceza",
      "idare",
      "vergi",
      "icra",
      "anayasa",
      "bolge_adliye",
      "yargitay",
      "danistay",
    ])
    .optional(),
  uyapFileRef: z.string().optional(),
  openedOn: z.string().optional(),
  status: z.string().optional(),
});

export const courtFileListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  branch: z
    .enum([
      "hukuk",
      "ceza",
      "idare",
      "vergi",
      "icra",
      "anayasa",
      "bolge_adliye",
      "yargitay",
      "danistay",
    ])
    .optional(),
});

// SPEC-002 §7.6 — Hearings
export const hearingAddRequestSchema = z.object({
  matterId: uuidSchema,
  courtFileId: uuidSchema.optional(),
  scheduledAt: isoDateTimeSchema,
  location: z.string().optional(),
  kind: z.string().optional(),
});

export const hearingListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  fromAt: z.string().optional(),
  toAt: z.string().optional(),
});

export const hearingUpdateRequestSchema = z.object({
  id: uuidSchema,
  location: z.string().nullable().optional(),
  kind: z.string().nullable().optional(),
  outcome: z.string().nullable().optional(),
});

// SPEC-002 §7.7 — Deadlines
export const deadlineAddRequestSchema = z.object({
  matterId: uuidSchema,
  label: z.string().min(1),
  dueAt: isoDateTimeSchema,
  basis: z.string().optional(),
  source: z.enum(["manual", "uyap", "uets", "ai_suggested"]).optional(),
});

export const deadlineListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  dueBefore: z.string().optional(),
  onlyOpen: z.boolean().optional(),
  confirmation: z.enum(["confirmed", "needs_review"]).optional(),
});

export const deadlineUpdateRequestSchema = z.object({
  id: uuidSchema,
  label: z.string().optional(),
  dueAt: isoDateTimeSchema.optional(),
  basis: z.string().nullable().optional(),
  completedAt: z.string().nullable().optional(),
});

// SPEC-002 §7.8 — Tasks
export const taskCreateRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  title: z.string().min(1),
  assigneeUserId: uuidSchema.optional(),
  dueAt: isoDateTimeSchema.optional(),
  priority: z.number().int().optional(),
});

export const taskListRequestSchema = listParamsSchema.extend({
  assigneeUserId: uuidSchema.optional(),
  status: z.enum(["todo", "in_progress", "blocked", "done", "cancelled"]).optional(),
  matterId: uuidSchema.optional(),
});

export const taskUpdateRequestSchema = z.object({
  id: uuidSchema,
  title: z.string().optional(),
  status: z.enum(["todo", "in_progress", "blocked", "done", "cancelled"]).optional(),
  assigneeUserId: uuidSchema.nullable().optional(),
  dueAt: z.string().nullable().optional(),
  priority: z.number().int().optional(),
});

// SPEC-002 §7.9 — Notes
export const noteAddRequestSchema = z.object({
  matterId: uuidSchema,
  type: z.enum(["legal_source", "operational"]),
  body: z.string().min(1),
});

export const noteListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  type: z.enum(["legal_source", "operational"]).optional(),
});

// SPEC-001 §6.11 — Finance / ledger (ADR-007)
export const ledgerAccountCreateRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  clientId: uuidSchema.optional(),
  name: z.string().min(1),
});

export const ledgerAccountListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  clientId: uuidSchema.optional(),
});

export const ledgerEntryAddRequestSchema = z.object({
  accountId: uuidSchema,
  entryType: z.enum(["fee", "expense", "collection", "adjustment", "reversal"]),
  amountKurus: z
    .number()
    .int()
    .refine((n) => n !== 0, "amountKurus must not be zero"),
  memo: z.string().optional(),
  valueDate: z.string().optional(),
  sourceRef: z.string().optional(),
});

export const ledgerEntryListRequestSchema = listParamsSchema.extend({
  accountId: uuidSchema.optional(),
  matterId: uuidSchema.optional(),
  entryType: z.enum(["fee", "expense", "collection", "adjustment", "reversal"]).optional(),
});

// SPEC-009 — Notifications & calendar
export const notificationListRequestSchema = listParamsSchema.extend({
  unreadOnly: z.boolean().optional(),
});

export const notificationMarkReadRequestSchema = z.object({
  id: uuidSchema,
});

export const notificationPrefGetRequestSchema = z.object({
  kind: z.string().optional(),
});

export const notificationPrefUpdateRequestSchema = z.object({
  kind: z.string().min(1),
  inApp: z.boolean().optional(),
  email: z.boolean().optional(),
  sms: z.boolean().optional(),
  digest: z.enum(["off", "daily", "weekly"]).optional(),
});

export const calendarTokenRevokeRequestSchema = z.object({
  id: uuidSchema,
});

// SPEC-002 §7.10 — Dashboard
export const dashboardSummaryRequestSchema = z.object({}).optional();

// SPEC-008 — Jobs
export const jobListRequestSchema = listParamsSchema.extend({
  status: z
    .enum(["draft", "queued", "awaiting_user", "running", "succeeded", "failed", "cancelled"])
    .optional(),
  kind: z
    .enum([
      "document_process",
      "uyap_portal_assist",
      "uyap_document_send",
      "uyap_query",
      "uyap_kurumsal_ws",
      "uets_ingest",
      "ai_run",
      "transcribe",
      "export",
      "backup",
    ])
    .optional(),
  matterId: uuidSchema.optional(),
});

export const jobCancelRequestSchema = z.object({
  id: uuidSchema,
});

export const jobConfirmRequestSchema = z.object({
  id: uuidSchema,
});

// SPEC-011 — Tenant onboarding / data import
export const importPreviewRequestSchema = z.object({
  entity: z.enum(["client", "matter", "party", "deadline"]),
  csvData: z.string().min(1),
  columnMapping: z.record(z.string(), z.string()).optional(),
  idempotencyKey: z.string().optional(),
});

export const importCommitRequestSchema = z.object({
  entity: z.enum(["client", "matter", "party", "deadline"]),
  csvData: z.string().min(1),
  columnMapping: z.record(z.string(), z.string()).optional(),
  idempotencyKey: z.string().min(1),
  previewToken: z.string().min(1),
});

export const importProfileSaveRequestSchema = z.object({
  name: z.string().min(1),
  entity: z.enum(["client", "matter", "party", "deadline"]),
  columnMapping: z.record(z.string(), z.string()),
});

export const importProfileListRequestSchema = z.object({
  entity: z.enum(["client", "matter", "party", "deadline"]).optional(),
});

// SPEC-005 — Document ingestion pipeline
export const documentRequestUploadSchema = z.object({
  matterId: uuidSchema,
  filename: z.string().min(1),
  mime: z.string().min(1),
  byteSize: z.number().int().positive(),
});

export const documentCommitUploadSchema = z.object({
  documentId: uuidSchema,
  sha256: z.string().length(64),
});

export const documentApplyCorrectionSchema = z.object({
  documentId: uuidSchema,
  correctedText: z.string().min(1),
  note: z.string().min(1).optional(),
});

export const documentReprocessSchema = z.object({
  documentId: uuidSchema,
  note: z.string().min(1).optional(),
});

export const documentListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  status: z
    .enum(["uploaded", "processing", "ready", "needs_review", "failed", "quarantined"])
    .optional(),
});

// SPEC-010 Part A — Document viewer
export const documentPresignDownloadSchema = z.object({
  documentId: uuidSchema,
});

export const citationListRequestSchema = listParamsSchema.extend({
  documentId: uuidSchema.optional(),
  aiRunId: uuidSchema.optional(),
});

// SPEC-011 §5 — Batch document import
export const batchDocumentImportSchema = z.object({
  matterId: uuidSchema,
  files: z
    .array(
      z.object({
        filename: z.string().min(1),
        mime: z.string().min(1),
        byteSize: z.number().int().positive(),
      }),
    )
    .min(1)
    .max(200),
});

export const batchDocumentCommitSchema = z.object({
  batchId: z.string().min(1),
  matterId: uuidSchema,
  commits: z
    .array(
      z.object({
        documentId: uuidSchema,
        sha256: z.string().length(64),
      }),
    )
    .min(1)
    .max(200),
});

// SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)

const courtSourceEnum = z.enum(["yargitay", "danistay", "aym", "emsal", "uyusmazlik", "bedesten"]);

export const kararlarSearchRequestSchema = z.object({
  court: courtSourceEnum,
  keywords: z.string().min(1),
  daire: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  exactPhrase: z.string().optional(),
  page: z.number().int().min(1).optional(),
});

export const kararlarGetDecisionRequestSchema = z.object({
  decisionId: z.string().min(1),
  court: courtSourceEnum,
});

export const kararlarSearchMevzuatRequestSchema = z.object({
  kanun: z.string().optional(),
  madde: z.string().optional(),
  query: z.string().optional(),
});

export const kararlarPinPrecedentRequestSchema = z.object({
  decisionId: z.string().min(1),
  court: courtSourceEnum,
  daire: z.string().optional(),
  date: z.string().optional(),
  esasNo: z.string().optional(),
  kararNo: z.string().optional(),
  snippet: z.string().min(1),
  sourceUrl: z.string().optional(),
  matterId: uuidSchema.optional(),
});

export const kararlarListPinnedRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  court: courtSourceEnum.optional(),
});

export const kararlarUnpinPrecedentRequestSchema = z.object({
  id: uuidSchema,
});

// --- AI Workspace (SPEC-004) ---

export const aiModeEnum = z.enum(["qa", "draft", "missing_doc_check"]);

export const aiAskRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  mode: aiModeEnum,
  message: z.string().min(1).max(4000),
  options: z
    .object({
      draftType: z.string().optional(),
      maxChunks: z.number().int().min(1).max(8).optional(),
    })
    .optional(),
});

export const aiRunListRequestSchema = listParamsSchema.extend({
  matterId: uuidSchema.optional(),
  mode: aiModeEnum.optional(),
});

export const aiRunGetRequestSchema = z.object({
  id: uuidSchema,
});

// SPEC-004 §6c — Masking preview (pre-flight before LLM call)
export const aiMaskPreviewRequestSchema = z.object({
  message: z.string().min(1).max(4000),
  matterId: uuidSchema.optional(),
});

// SPEC-014 §10 — Template CRUD APIs

export const templateListRequestSchema = listParamsSchema.extend({
  category: z.string().optional(),
  isActive: z.boolean().optional(),
  status: z
    .enum([
      "draft_internal",
      "lawyer_review_pending",
      "lawyer_reviewed",
      "active",
      "deprecated",
      "archived",
    ])
    .optional(),
  riskLevel: z.enum(["low", "medium", "high"]).optional(),
});

export const templateGetRequestSchema = z.object({
  id: uuidSchema,
});

export const templateCreateRequestSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  body: z.string().min(1),
  variables: z.record(z.string(), z.unknown()).optional(),
  jurisdiction: z.string().optional(),
  riskLevel: z.enum(["low", "medium", "high"]).optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export const templateSampleReviewSchema = z.object({
  sampleId: z.string().min(1),
  templateKey: z.string().optional(),
  anonymized: z.boolean(),
  approved: z.boolean(),
  reviewedAt: isoDateTimeSchema,
  caveat: z.string().optional(),
});

export const templateReviewMetadataSchema = z.object({
  name: z.string().min(1),
  baroSicilNo: z.string().min(1).optional(),
  internalReviewerId: z.string().min(1).optional(),
  reviewDate: isoDateTimeSchema,
  version: z.number().int().min(1),
  scope: z.string().min(1),
  legalSources: z.array(z.string().min(1)).min(1),
  changeNote: z.string().min(1),
  approvedAiSections: z.array(z.string().min(1)).min(1),
  approvedNeverAiFields: z.array(z.string().min(1)).min(1),
  exportGateApproval: z.boolean(),
  validatorTestsPassed: z.boolean().optional(),
  uyapExportTested: z.boolean().optional(),
  sampleReviews: z.array(templateSampleReviewSchema).optional(),
  caveat: z.string().optional(),
});

export const templateUpdateRequestSchema = z.object({
  id: uuidSchema,
  name: z.string().optional(),
  category: z.string().optional(),
  body: z.string().optional(),
  variables: z.record(z.string(), z.unknown()).optional(),
  jurisdiction: z.string().optional(),
  isActive: z.boolean().optional(),
  riskLevel: z.enum(["low", "medium", "high"]).optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
  status: z
    .enum([
      "draft_internal",
      "lawyer_review_pending",
      "lawyer_reviewed",
      "active",
      "deprecated",
      "archived",
    ])
    .optional(),
  lawyerReviewed: z.boolean().optional(),
  reviewingLawyer: templateReviewMetadataSchema.optional(),
  reviewedAt: isoDateTimeSchema.optional(),
});

export const templateCloneRequestSchema = z.object({
  sourceId: uuidSchema,
  name: z.string().min(1),
});

export const templateRenderRequestSchema = z.object({
  templateId: uuidSchema,
  matterId: uuidSchema.optional(),
  bindings: z.record(z.string(), z.string()).optional(),
});

export const templateExportRequestSchema = z.object({
  templateId: uuidSchema,
  format: z.enum(["docx", "pdf", "udf"]),
  matterId: uuidSchema.optional(),
  bindings: z.record(z.string(), z.string()).optional(),
});

// SPEC-013 — Deadline engine

const jurisdictionEnum = z.enum(["HMK", "CMK", "IYUK", "IIK", "custom"]);

const triggerEventEnum = z.enum([
  "tebligat",
  "tefhim",
  "gerekceli_karar_tebligi",
  "ilan",
  "ogrenme",
  "mahkeme_karari",
]);

const deadlineAssumptionsSchema = z.object({
  courtGrantedExtensionDays: z.number().int().min(0).optional(),
  judicialVacationApplicableOverride: z.boolean().optional(),
  specialProcedureCode: z.string().optional(),
});

export const deadlineComputeRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  jurisdiction: jurisdictionEnum,
  ruleKey: z.string().min(1),
  triggerEvent: triggerEventEnum,
  triggerDate: z.string().min(1),
  assumptions: deadlineAssumptionsSchema.optional(),
});

export const deadlineCreateFromComputationRequestSchema = z.object({
  matterId: uuidSchema,
  label: z.string().min(1),
  jurisdiction: jurisdictionEnum,
  ruleKey: z.string().min(1),
  triggerEvent: triggerEventEnum,
  triggerDate: z.string().min(1),
  assumptions: deadlineAssumptionsSchema.optional(),
});

export const deadlineOverrideRequestSchema = z.object({
  deadlineId: uuidSchema,
  overrideKind: z.enum([
    "trigger_date",
    "trigger_event",
    "rule_version",
    "extension_days",
    "judicial_vacation_applicability",
    "special_procedure",
  ]),
  newValue: z.string().min(1),
  reason: z.string().min(1),
  legalBasis: z.string().optional(),
});

export const legalRuleListRequestSchema = z.object({
  jurisdiction: jurisdictionEnum.optional(),
  ruleKey: z.string().optional(),
  status: z.enum(["draft", "active", "deprecated"]).optional(),
});

export const holidayListRequestSchema = z.object({
  year: z.number().int().min(1900).max(2200).optional(),
  type: z
    .enum(["official_holiday", "judicial_vacation", "icra_special", "weekend_override"])
    .optional(),
});

// SPEC-003 — UYAP Helper Bridge

export const commandNameEnum = z.enum([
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
]);

export const nativeHelperCapabilityEnum = z.enum([
  "uyap.portalAssist",
  "uyap.documentSend",
  "uets.ingest",
  "signature.handoff",
  "localFiles.pickAndHash",
  "ocr.localExtract",
  "ai.localDrafting",
]);

export const bridgeCommandSchema = z.object({
  type: z.literal("command"),
  sessionKey: z.string().min(1),
  id: z.string().min(1),
  jobId: z.string().optional(),
  name: commandNameEnum,
  params: z.record(z.string(), z.unknown()),
});

export const bridgePairMessageSchema = z.object({
  type: z.literal("pair"),
  token: z.string().min(1),
  webAppVersion: z.string().min(1),
});

export const bridgeEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("ack"), id: z.string(), jobId: z.string().optional() }),
  z.object({
    type: z.literal("progress"),
    id: z.string(),
    jobId: z.string().optional(),
    pct: z.number().optional(),
    message: z.string().optional(),
  }),
  z.object({
    type: z.literal("needs_confirmation"),
    id: z.string(),
    jobId: z.string(),
    summary: z.string(),
    cost: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    type: z.literal("result"),
    id: z.string(),
    jobId: z.string().optional(),
    artifacts: z
      .array(
        z.object({
          kind: z.string(),
          filename: z.string(),
          sha256: z.string(),
          byteSize: z.number().int(),
        }),
      )
      .optional(),
    data: z.record(z.string(), z.unknown()).optional(),
  }),
  z.object({
    type: z.literal("error"),
    id: z.string(),
    jobId: z.string().optional(),
    code: z.string(),
    reason: z.string(),
    retryable: z.boolean(),
  }),
]);

export const pairingVerifyRequestSchema = z.object({
  token: z.string().min(1),
});

export const helperSessionRegisterRequestSchema = z.object({
  pairingId: z.string().min(1),
  sessionKey: z.string().min(1),
  helperVersion: z.string().min(1),
  capabilities: z.array(nativeHelperCapabilityEnum),
});

export const helperJobEventRequestSchema = z.object({
  jobId: uuidSchema,
  sessionKey: z.string().min(1),
  event: bridgeEventSchema,
});

export const uyapJobCreateRequestSchema = z.object({
  kind: z.enum(["uyap_portal_assist", "uyap_document_send", "uyap_query", "uets_ingest"]),
  matterId: uuidSchema.optional(),
  command: commandNameEnum,
  params: z.record(z.string(), z.unknown()),
});

export const uyapJobListRequestSchema = listParamsSchema.extend({
  status: z
    .enum(["draft", "queued", "awaiting_user", "running", "succeeded", "failed", "cancelled"])
    .optional(),
  kind: z
    .enum([
      "uyap_portal_assist",
      "uyap_document_send",
      "uyap_query",
      "uyap_kurumsal_ws",
      "uets_ingest",
    ])
    .optional(),
  matterId: uuidSchema.optional(),
});

export const uyapPageTypeSchema = z.enum([
  "unknown",
  "login",
  "dashboard",
  "case_detail",
  "case_search",
  "hearings",
  "documents",
  "document_upload",
  "safahat",
]);

export const uyapPageSnapshotSchema = z.object({
  source: z.literal("UYAP"),
  pageType: uyapPageTypeSchema,
  url: z.string().url(),
  capturedAt: isoDateTimeSchema,
  visibleTextBlocks: z.array(
    z.object({
      label: z.string().min(1),
      value: z.string(),
    }),
  ),
  tables: z.array(
    z.object({
      title: z.string().min(1),
      headers: z.array(z.string()),
      rows: z.array(z.array(z.string())),
    }),
  ),
});

export const uyapSyncReviewRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  snapshot: uyapPageSnapshotSchema,
});

export const uyapSyncReviewListRequestSchema = z.object({
  matterId: uuidSchema.optional(),
  status: z.enum(["pending_review", "approved", "rejected", "auto_applied"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const uyapSyncReviewResolveRequestSchema = z
  .object({
    reviewId: z.string().min(1).optional(),
    matterId: uuidSchema.optional(),
    snapshot: uyapPageSnapshotSchema.optional(),
  })
  .refine((value) => value.reviewId || value.snapshot, {
    message: "reviewId or snapshot is required",
  });

// SPEC-003 §10 — UETS tebligat schemas
export const tebligatMetadataSchema = z.object({
  tebligatId: z.string().min(1),
  tebligatEvragiId: z.string().min(1),
  gonderen: z.string().min(1),
  alici: z.string().min(1),
  tebligatTarihi: z.string().min(1),
  tebligatTuru: z.string().min(1),
  durum: z.enum(["okundu", "okunmadi", "yasal"]),
  dosyaNo: z.string().optional(),
  esasNo: z.string().optional(),
  kararNo: z.string().optional(),
  mahkeme: z.string().optional(),
  ozet: z.string().optional(),
  pdfStorageKey: z.string().optional(),
});

export const uetsIngestRequestSchema = z.object({
  jobId: uuidSchema,
  sessionKey: z.string().min(1),
  tebligat: tebligatMetadataSchema,
  matterId: uuidSchema.optional(),
  pdfSha256: z.string().length(64),
  pdfByteSize: z.number().int().positive(),
});

export const uyapArtifactPromoteRequestSchema = z.object({
  artifactId: uuidSchema,
  matterId: uuidSchema,
  originalFilename: z.string().min(1).optional(),
  mimeType: z.string().min(1).optional(),
  storageKey: z.string().min(1).optional(),
  contentSha256: z.string().length(64).optional(),
  byteSize: z.number().int().positive().optional(),
});

// SPEC-007 §5 — Backup status (no request body, GET only)

// KVKK compliance — tenant export/shred
export const tenantShredRequestSchema = z.object({
  confirmToken: z.string().min(1).optional(),
});

// KVKK compliance — retention policy CRUD
const retentionResourceTypeEnum = z.enum([
  "client",
  "matter",
  "party",
  "court_file",
  "hearing",
  "deadline",
  "task",
  "note",
  "document",
  "enforcement_file",
  "pinned_precedent",
]);

export const retentionPolicyCreateRequestSchema = z.object({
  resourceType: retentionResourceTypeEnum,
  retainDays: z.number().int().min(1).max(3650).optional(),
  action: z.enum(["archive", "hard_delete"]).optional(),
});

export const retentionPolicyUpdateRequestSchema = z.object({
  id: uuidSchema,
  retainDays: z.number().int().min(1).max(3650).optional(),
  action: z.enum(["archive", "hard_delete"]).optional(),
  isActive: z.boolean().optional(),
});

export const retentionPolicyDeleteRequestSchema = z.object({
  id: uuidSchema,
});

// KVKK m.10 — Privacy notice schemas (launch-blocker L2)
const noticeKindSchema = z.enum(["aydinlatma", "acik_riza"]);

export const privacyNoticeGetRequestSchema = z.object({
  kind: noticeKindSchema,
  scope: z.string().optional(),
});

export const privacyNoticeListRequestSchema = z.object({
  kind: noticeKindSchema.optional(),
  scope: z.string().optional(),
  includeInactive: z.boolean().optional(),
});

export const privacyNoticeCreateRequestSchema = z.object({
  kind: noticeKindSchema,
  scope: z.string().optional(),
  title: z.string().min(1).max(500),
  body: z.string().min(1),
});

export const privacyNoticeUpdateRequestSchema = z.object({
  id: uuidSchema,
  title: z.string().min(1).max(500).optional(),
  body: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
});

// L5 — Processor registry schemas
const transferBasisValues = [
  "none",
  "not_personal_data",
  "adequacy_decision",
  "standard_contract_controller_to_controller",
  "standard_contract_controller_to_processor",
  "standard_contract_processor_to_processor",
  "standard_contract_processor_to_controller",
  "bcr",
  "undertaking_board_permission",
  "public_body_agreement_board_permission",
  "exceptional_explicit_consent_informed_risks",
  "exceptional_contract_with_data_subject",
  "exceptional_contract_for_data_subject_benefit",
  "exceptional_overriding_public_interest",
  "exceptional_claims",
  "exceptional_vital_interests",
  "exceptional_public_register",
  "other_do_not_use_without_legal_review",
] as const;

const subprocessorSchema = z.object({
  name: z.string().min(1),
  country: z.string().min(1),
  role: z.string().min(1),
  transferBasis: z.enum(transferBasisValues),
});

export const processorListRequestSchema = z.object({
  includeInactive: z.boolean().optional(),
});

export const processorCreateRequestSchema = z.object({
  name: z.string().min(1).max(200),
  serviceKind: z.string().min(1),
  role: z.string().min(1),
  country: z.string().optional(),
  region: z.string().optional(),
  dpaRef: z.string().optional(),
  transferBasis: z.enum(transferBasisValues),
  standardContractType: z.string().optional(),
  standardContractRef: z.string().optional(),
  subprocessorChain: z.array(subprocessorSchema).optional(),
});

export const processorUpdateRequestSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(200).optional(),
  serviceKind: z.string().min(1).optional(),
  role: z.string().min(1).optional(),
  country: z.string().optional(),
  region: z.string().optional(),
  dpaRef: z.string().optional(),
  transferBasis: z.enum(transferBasisValues).optional(),
  standardContractType: z.string().optional(),
  standardContractRef: z.string().optional(),
  subprocessorChain: z.array(subprocessorSchema).optional(),
  isActive: z.boolean().optional(),
});

// KVKK consent management schemas (Mode 2 production hardening)
const consentScopeValues = [
  "cloud_ai_processing",
  "cloud_ai_cross_border_transfer",
  "cloud_ocr_processing",
  "cloud_ocr_cross_border_transfer",
  "cloud_storage_cross_border_transfer",
  "special_category_processing",
  "marketing",
  "product_analytics_optional",
] as const;

export const consentListRequestSchema = z.object({
  subjectClientId: uuidSchema.optional(),
  scope: z.enum(consentScopeValues).optional(),
  granted: z.boolean().optional(),
  includeRevoked: z.boolean().optional(),
});

export const consentGrantRequestSchema = z.object({
  subjectClientId: uuidSchema.optional(),
  scope: z.enum(consentScopeValues),
  textRef: z.string().max(500).optional(),
});

export const consentRevokeRequestSchema = z.object({
  id: uuidSchema,
});

// KVKK processing basis management schemas (Mode 2 production hardening)
const legalBasisValues = [
  "explicit_consent",
  "law_explicitly_provided",
  "vital_interests",
  "contract",
  "legal_obligation",
  "made_public_by_data_subject",
  "establish_exercise_defense_claims",
  "legitimate_interest",
  "special_category_explicit_consent",
  "special_category_legal_basis",
  "not_personal_data",
  "other_do_not_use_without_legal_review",
] as const;

export const processingBasisListRequestSchema = z.object({
  purpose: z.string().optional(),
  subjectClientId: uuidSchema.optional(),
  processorId: uuidSchema.optional(),
  includeRevoked: z.boolean().optional(),
});

export const processingBasisCreateRequestSchema = z.object({
  subjectClientId: uuidSchema.optional(),
  purpose: z.string().min(1).max(200),
  processorId: uuidSchema.optional(),
  legalBasis: z.enum(legalBasisValues),
  transferBasis: z.enum(transferBasisValues),
  dataRegion: z.string().max(100).optional(),
  policyVersion: z.string().min(1).max(50),
  consentId: uuidSchema.optional(),
  validUntil: isoDateTimeSchema.optional(),
  notes: z.string().max(2000).optional(),
});

export const processingBasisRevokeRequestSchema = z.object({
  id: uuidSchema,
});

// SPEC-002 §7.2 — Client update
export const clientUpdateRequestSchema = z.object({
  id: uuidSchema,
  displayName: z.string().min(1).optional(),
  email: z.string().email().nullable().optional(),
  phone: z.string().nullable().optional(),
  address: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
});

// SPEC-002 §7.3 — Matter assign
export const matterAssignRequestSchema = z.object({
  matterId: uuidSchema,
  userId: uuidSchema,
  roleOnMatter: z.string().optional(),
});

// SPEC-002 §7.4 — Party update
export const partyUpdateRequestSchema = z.object({
  id: uuidSchema,
  role: z
    .enum(["davaci", "davali", "vekil", "muvekkil", "ucuncu_kisi", "tanik", "bilirkisi"])
    .optional(),
  displayName: z.string().min(1).optional(),
  isClient: z.boolean().optional(),
  clientId: uuidSchema.nullable().optional(),
  contact: z.string().nullable().optional(),
});

// SPEC-002 §7.5 — Court file update
export const courtFileUpdateRequestSchema = z.object({
  id: uuidSchema,
  esasNo: z.string().nullable().optional(),
  kararNo: z.string().nullable().optional(),
  courtName: z.string().nullable().optional(),
  courtUnit: z.string().nullable().optional(),
  branch: z
    .enum([
      "hukuk",
      "ceza",
      "idare",
      "vergi",
      "icra",
      "anayasa",
      "bolge_adliye",
      "yargitay",
      "danistay",
    ])
    .nullable()
    .optional(),
  uyapFileRef: z.string().nullable().optional(),
  openedOn: z.string().nullable().optional(),
  status: z.string().nullable().optional(),
});

// SPEC-002 §7.6 — Interim decision
export const interimDecisionAddRequestSchema = z.object({
  matterId: uuidSchema,
  hearingId: uuidSchema.optional(),
  decidedOn: z.string(),
  text: z.string().min(1),
  actionRequired: z.boolean().optional(),
});

// SPEC-002 §7.7 — Deadline confirm/complete
export const deadlineConfirmRequestSchema = z.object({
  id: uuidSchema,
});

export const deadlineCompleteRequestSchema = z.object({
  id: uuidSchema,
});
