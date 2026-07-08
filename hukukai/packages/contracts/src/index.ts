// Shared API/RPC contracts — mirror docs/specs/002-api-contract-dava-core.md.
// dava-yönetimi is primary (icra is secondary/dormant), so the dashboard is dava-focused (SPEC-002 §7.10).
import type {
  AiClaim,
  AiDataClass,
  AiVerification,
  CitationSpan,
  Client,
  ClientKind,
  CourtFile,
  CourtSource,
  Deadline,
  DeadlineConfirmation,
  DeadlineSource,
  DecisionText,
  Hearing,
  Job,
  JobKind,
  JobStatus,
  JudicialBranch,
  JwtClaims,
  LedgerAccount,
  LedgerEntry,
  LedgerEntryType,
  LegalDecision,
  LegislationText,
  LoginResult,
  Matter,
  MatterKind,
  MatterStatus,
  Note,
  NoteType,
  Notification,
  NotificationPref,
  Party,
  PartyRole,
  PinnedPrecedent,
  PackageCode,
  Task,
  TaskStatus,
  UserRole,
} from "@hukukai/domain";

// SPEC-002 §7 — API error envelope
export type ApiError = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  traceId?: string;
};

export type ApiSuccess<T> = {
  ok: true;
  data: T;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// SPEC-006 — Auth request/response shapes
export type LoginRequest = {
  kratosSessionToken: string;
};

export type LoginResponse = LoginResult;

// SPEC-006 §4 — Refresh token flow
export type RefreshRequest = {
  refreshToken: string;
};

export type RefreshResponse = {
  accessToken: string;
  refreshToken: string;
  claims: JwtClaims;
};

export type LogoutRequest = {
  refreshToken?: string;
};

export type LogoutResponse = {
  revoked: true;
};

// Re-export auth types for convenience
export type { JwtClaims, LoginResult } from "@hukukai/domain";

export type NativeHelperCapability =
  | "uyap.portalAssist"
  | "uyap.documentSend"
  | "uets.ingest"
  | "signature.handoff"
  | "localFiles.pickAndHash"
  | "ocr.localExtract"
  | "ai.localDrafting";

// SPEC-003 §7 — Bridge command names (§8 capability table)
export type CommandName =
  | "uyap.openSession"
  | "uyap.queryFile"
  | "uyap.listSafahat"
  | "uyap.downloadDocument"
  | "uyap.prepareSend"
  | "uyap.confirmSend"
  | "uyap.promoteArtifact"
  | "uets.scanInbox"
  | "uets.fetchTebligat"
  | "sign.eimza"
  | "sign.mobil"
  | "files.pick"
  | "files.hash"
  | "ocr.extract"
  | "ai.localDraft";

// SPEC-003 §7 — Bridge message envelope
export type BridgeCommand = {
  type: "command";
  sessionKey: string;
  id: string;
  jobId?: string;
  name: CommandName;
  params: Record<string, unknown>;
};

export type BridgePairMessage = {
  type: "pair";
  token: string;
  webAppVersion: string;
};

export type BridgePairedEvent = {
  type: "paired";
  sessionKey: string;
  capabilities: NativeHelperCapability[];
  helperVersion: string;
};

export type ArtifactRef = {
  kind: string;
  filename: string;
  sha256: string;
  byteSize: number;
};

export type BridgeEvent =
  | { type: "ack"; id: string; jobId?: string }
  | { type: "progress"; id: string; jobId?: string; pct?: number; message?: string }
  | {
      type: "needs_confirmation";
      id: string;
      jobId: string;
      summary: string;
      cost?: Record<string, unknown>;
    }
  | {
      type: "result";
      id: string;
      jobId?: string;
      artifacts?: ArtifactRef[];
      data?: Record<string, unknown>;
    }
  | { type: "error"; id: string; jobId?: string; code: string; reason: string; retryable: boolean };

export type BridgeMessage = BridgeCommand | BridgePairMessage | BridgePairedEvent | BridgeEvent;

// SPEC-003 §5 — Pairing token
export type PairingTokenResponse = {
  token: string;
  expiresInSec: number;
};

export type PairingVerifyRequest = {
  token: string;
};

export type PairingVerifyResponse = {
  valid: boolean;
  pairingId?: string;
};

// SPEC-003 §5c — Session registration (helper → API after pairing)
export type HelperSessionRegisterRequest = {
  pairingId: string;
  sessionKey: string;
  helperVersion: string;
  capabilities: NativeHelperCapability[];
};

export type HelperSessionRegisterResponse = {
  registered: boolean;
};

// SPEC-003 §6 — Helper discovery (loopback HTTP, safe data only)
export type HelperInfoResponse = {
  version: string;
  protocolVersion: string;
  status: "stub" | "unpaired" | "ready";
  capabilities: NativeHelperCapability[];
};

// SPEC-003 §9 — Job event reporting (helper → API; API writes audit)
export type HelperJobEventRequest = {
  jobId: string;
  sessionKey: string;
  event: BridgeEvent;
};

export type HelperJobEventResponse = {
  accepted: boolean;
};

// SPEC-003 §8 — UYAP job CRUD
export type UyapJobCreateRequest = {
  kind: "uyap_portal_assist" | "uyap_document_send" | "uyap_query" | "uets_ingest";
  matterId?: string;
  command: CommandName;
  params: Record<string, unknown>;
};

// SPEC-003 §10 — UETS tebligat metadata (from helper scan/fetch)
export type TebligatMetadata = {
  tebligatId: string;
  tebligatEvragiId: string;
  gonderen: string;
  alici: string;
  tebligatTarihi: string;
  tebligatTuru: string;
  durum: "okundu" | "okunmadi" | "yasal";
  dosyaNo?: string;
  esasNo?: string;
  kararNo?: string;
  mahkeme?: string;
  ozet?: string;
  pdfStorageKey?: string;
};

export type UetsScanInboxResult = {
  tebligatlar: TebligatMetadata[];
  toplam: number;
};

export type UetsFetchTebligatResult = {
  tebligat: TebligatMetadata;
  pdfSha256: string;
  pdfByteSize: number;
};

// SPEC-003 §10 — UETS ingestion request (helper → API after fetching tebligat)
export type UetsIngestRequest = {
  jobId: string;
  sessionKey: string;
  tebligat: TebligatMetadata;
  matterId?: string;
  pdfSha256: string;
  pdfByteSize: number;
};

export type UetsIngestResponse = {
  accepted: boolean;
  deadlineId?: string;
  documentId?: string;
};

export type UyapArtifactPromoteRequest = {
  artifactId: string;
  matterId: string;
  originalFilename?: string;
  mimeType?: string;
  storageKey?: string;
  contentSha256?: string;
  byteSize?: number;
};

export type UyapArtifactPromoteResponse = {
  artifactId: string;
  documentId: string;
  status: "promoted" | "already_promoted";
};

export type UyapJobCreateResponse = {
  jobId: string;
  status: "awaiting_user" | "queued";
};

export type UyapJobListRequest = ListParams & {
  status?: JobStatus;
  kind?: JobKind;
  matterId?: string;
};

export type UyapJobListResponse = Page<Job>;

export type Page<T> = {
  items: T[];
  nextCursor: string | null;
  total?: number;
};

export type ListParams = {
  cursor?: string;
  limit?: number;
  q?: string;
};

export type ClientCreateRequest = {
  kind: ClientKind;
  displayName: string;
  vkn?: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
};

export type ClientCreateResponse = {
  id: string;
  createdAt: string;
};

export type ClientListRequest = ListParams;
export type ClientListResponse = Page<Client>;

export type MatterCreateRequest = {
  clientId: string;
  title: string;
  kind: MatterKind;
  referenceCode?: string;
  ownerUserId?: string;
  openedOn?: string;
};

export type MatterCreateResponse = {
  id: string;
  createdAt: string;
};

export type MatterListRequest = ListParams & {
  status?: MatterStatus;
  ownerUserId?: string;
  kind?: MatterKind;
};

export type MatterListResponse = Page<Matter>;

export type PartyAddRequest = {
  matterId: string;
  role: PartyRole;
  displayName: string;
  isClient?: boolean;
  clientId?: string;
  vkn?: string;
  contact?: string;
};

export type PartyAddResponse = {
  id: string;
  createdAt: string;
};

export type PartyListRequest = ListParams & {
  matterId?: string;
  role?: PartyRole;
  clientId?: string;
};

export type PartyListResponse = Page<Party>;

export type CourtFileAddRequest = {
  matterId: string;
  esasNo?: string;
  kararNo?: string;
  courtName?: string;
  courtUnit?: string;
  branch?: JudicialBranch;
  uyapFileRef?: string;
  openedOn?: string;
  status?: string;
};

export type CourtFileAddResponse = {
  id: string;
  createdAt: string;
};

export type CourtFileListRequest = ListParams & {
  matterId?: string;
  branch?: JudicialBranch;
};

export type CourtFileListResponse = Page<CourtFile>;

export type HearingAddRequest = {
  matterId: string;
  courtFileId?: string;
  scheduledAt: string;
  location?: string;
  kind?: string;
};

export type HearingAddResponse = {
  id: string;
  createdAt: string;
};

export type HearingListRequest = ListParams & {
  matterId?: string;
  fromAt?: string;
  toAt?: string;
};

export type HearingListResponse = Page<Hearing>;

export type DeadlineAddRequest = {
  matterId: string;
  label: string;
  dueAt: string;
  basis?: string;
  source?: DeadlineSource;
};

export type DeadlineAddResponse = {
  id: string;
  confirmation: DeadlineConfirmation;
};

export type DeadlineListRequest = ListParams & {
  matterId?: string;
  dueBefore?: string;
  onlyOpen?: boolean;
  confirmation?: DeadlineConfirmation;
};

export type DeadlineListResponse = Page<Deadline>;

export type TaskCreateRequest = {
  matterId?: string;
  title: string;
  assigneeUserId?: string;
  dueAt?: string;
  priority?: number;
};

export type TaskCreateResponse = {
  id: string;
  createdAt: string;
};

export type TaskListRequest = ListParams & {
  assigneeUserId?: string;
  status?: TaskStatus;
  matterId?: string;
};

export type TaskListResponse = Page<Task>;

// --- Single-entity fetch ---

export type MatterGetResponse = Matter;

// --- Update/remove lifecycle (SPEC-001, SPEC-002) ---

export type RemoveResponse = { deleted: true };

export type MatterUpdateRequest = {
  title?: string;
  status?: MatterStatus;
  ownerUserId?: string | null;
  referenceCode?: string | null;
};

export type MatterUpdateResponse = { updatedAt: string };

export type DeadlineUpdateRequest = {
  label?: string;
  dueAt?: string;
  basis?: string | null;
  completedAt?: string | null;
};

export type DeadlineUpdateResponse = { updatedAt: string };

export type HearingUpdateRequest = {
  location?: string | null;
  kind?: string | null;
  outcome?: string | null;
};

export type HearingUpdateResponse = { updatedAt: string };

export type TaskUpdateRequest = {
  title?: string;
  status?: TaskStatus;
  assigneeUserId?: string | null;
  dueAt?: string | null;
  priority?: number;
};

export type TaskUpdateResponse = { updatedAt: string };

// SPEC-002 §7.1 — Session
export type SessionMeResponse = {
  user: { id: string; displayName: string; email: string };
  tenant: { id: string; name: string; packageCode: PackageCode };
  roles: UserRole[];
};

// SPEC-002 §7.2 — Client get/update/archive
export type ClientGetResponse = Client;
export type ClientUpdateRequest = {
  id: string;
  displayName?: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  notes?: string | null;
};
export type ClientUpdateResponse = { updatedAt: string };
export type ClientArchiveResponse = { id: string; deletedAt: string };

// SPEC-002 §7.3 — Matter archive/assign
export type MatterArchiveResponse = { id: string; deletedAt: string };
export type MatterAssignRequest = {
  matterId: string;
  userId: string;
  roleOnMatter?: string;
};
export type MatterAssignResponse = { ok: true };

// SPEC-002 §7.4 — Party update
export type PartyUpdateRequest = {
  id: string;
  role?: PartyRole;
  displayName?: string;
  isClient?: boolean;
  clientId?: string | null;
  contact?: string | null;
};
export type PartyUpdateResponse = { updatedAt: string };

// SPEC-002 §7.5 — Court file update
export type CourtFileUpdateRequest = {
  id: string;
  esasNo?: string | null;
  kararNo?: string | null;
  courtName?: string | null;
  courtUnit?: string | null;
  branch?: JudicialBranch | null;
  uyapFileRef?: string | null;
  openedOn?: string | null;
  status?: string | null;
};
export type CourtFileUpdateResponse = { updatedAt: string };

// SPEC-002 §7.6 — Interim decision
export type InterimDecisionAddRequest = {
  matterId: string;
  hearingId?: string;
  decidedOn: string;
  text: string;
  actionRequired?: boolean;
};
export type InterimDecisionAddResponse = { id: string; createdAt: string };

// SPEC-002 §7.7 — Deadline confirm/complete
export type DeadlineConfirmResponse = { id: string; confirmation: "confirmed" };
export type DeadlineCompleteResponse = { id: string; completedAt: string };

// --- Notes (SPEC-001 §6.5) ---

export type NoteAddRequest = {
  matterId: string;
  type: NoteType;
  body: string;
};

export type NoteAddResponse = {
  id: string;
  createdAt: string;
};

export type NoteListRequest = ListParams & {
  matterId?: string;
  type?: NoteType;
};

export type NoteListResponse = Page<Note>;

// --- Finance & ledger (SPEC-001 §6.11, ADR-007) ---

export type LedgerAccountCreateRequest = {
  matterId?: string;
  clientId?: string;
  name: string;
};

export type LedgerAccountCreateResponse = {
  id: string;
  createdAt: string;
};

export type LedgerAccountListRequest = ListParams & {
  matterId?: string;
  clientId?: string;
};

export type LedgerAccountListResponse = Page<LedgerAccount>;

export type LedgerEntryAddRequest = {
  accountId: string;
  entryType: LedgerEntryType;
  amountKurus: number;
  memo?: string;
  valueDate?: string;
  sourceRef?: string;
};

export type LedgerEntryAddResponse = {
  id: string;
  createdAt: string;
};

export type LedgerEntryListRequest = ListParams & {
  accountId?: string;
  matterId?: string;
  entryType?: LedgerEntryType;
};

export type LedgerEntryListResponse = Page<LedgerEntry>;

export type LedgerBalanceResponse = {
  accountId: string;
  balanceKurus: number;
  currency: string;
  entryCount: number;
};

// --- Notifications & calendar (SPEC-009) ---

export type NotificationListRequest = ListParams & {
  unreadOnly?: boolean;
};

export type NotificationListResponse = Page<Notification>;

export type NotificationMarkReadRequest = {
  id: string;
};

export type NotificationMarkReadResponse = {
  id: string;
  readAt: string;
};

export type NotificationPrefGetRequest = {
  kind?: string;
};

export type NotificationPrefGetResponse = {
  items: NotificationPref[];
};

export type NotificationPrefUpdateRequest = {
  kind: string;
  inApp?: boolean;
  email?: boolean;
  sms?: boolean;
  digest?: "off" | "daily" | "weekly";
};

export type NotificationPrefUpdateResponse = {
  id: string;
  updatedAt: string;
};

export type CalendarTokenCreateResponse = {
  id: string;
  token: string;
  createdAt: string;
};

export type CalendarTokenRevokeRequest = {
  id: string;
};

export type CalendarTokenRevokeResponse = {
  id: string;
  revokedAt: string;
};

export type CalendarEvent = {
  uid: string;
  title: string;
  description?: string;
  startAt: string;
  endAt?: string;
  location?: string;
  url?: string;
};

export type CalendarFeedResponse = {
  ics: string;
};

// --- Jobs (SPEC-008) ---

export type JobListRequest = ListParams & {
  status?: JobStatus;
  kind?: JobKind;
  matterId?: string;
};

export type JobListResponse = Page<Job>;

export type JobGetResponse = Job;

export type JobCancelRequest = {
  id: string;
};

export type JobCancelResponse = {
  id: string;
  cancelledAt: string;
};

export type JobConfirmRequest = {
  id: string;
};

export type JobConfirmResponse = {
  id: string;
  confirmedAt: string;
};

// --- SSE Events (SPEC-010 Part B / D26) ---

export type WebEvent =
  | { type: "job.updated"; jobId: string; kind: JobKind; status: JobStatus }
  | { type: "document.updated"; documentId: string; status: string }
  | { type: "notification.created"; notificationId: string }
  | { type: "deadline.changed"; deadlineId: string }
  | { type: "ai.run.updated"; runId: string; status: string }
  | { type: "ping" };

// --- Tenant onboarding / data import (SPEC-011 / D30) ---

export type ImportEntity = "client" | "matter" | "party" | "deadline";

export type ImportRowResult = {
  row: number;
  status: "create" | "update" | "skip" | "error";
  reason?: string;
  entityId?: string;
};

export type ImportPreviewRequest = {
  entity: ImportEntity;
  csvData: string;
  columnMapping?: Record<string, string>;
  idempotencyKey?: string;
};

export type ImportPreviewResponse = {
  entity: ImportEntity;
  totalRows: number;
  creates: number;
  updates: number;
  skips: number;
  errors: number;
  previewToken: string;
  errorRows: ImportRowResult[];
  previewRows: ImportRowResult[];
};

export type ImportCommitRequest = {
  entity: ImportEntity;
  csvData: string;
  columnMapping?: Record<string, string>;
  idempotencyKey: string;
  previewToken: string;
};

export type ImportCommitResponse = {
  jobId: string;
  status: "queued";
};

export type ImportProfileSaveRequest = {
  name: string;
  entity: ImportEntity;
  columnMapping: Record<string, string>;
};

export type ImportProfileSaveResponse = {
  id: string;
};

export type ImportProfileListRequest = {
  entity?: ImportEntity;
};

export type ImportProfileListResponse = {
  items: Array<{
    id: string;
    name: string;
    entity: ImportEntity;
    columnMapping: Record<string, string>;
  }>;
};

// --- Document ingestion pipeline (SPEC-005 / D15) ---

export type DocStatus =
  | "uploaded"
  | "processing"
  | "ready"
  | "needs_review"
  | "failed"
  | "quarantined";
export type DocSourceKind = "upload" | "uyap" | "uets" | "generated";

export type DocumentRequestUploadRequest = {
  matterId: string;
  filename: string;
  mime: string;
  byteSize: number;
};

export type DocumentRequestUploadResponse = {
  documentId: string;
  uploadUrl: string;
  storageKey: string;
};

export type DocumentCommitUploadRequest = {
  documentId: string;
  sha256: string;
};

export type DocumentCommitUploadResponse = {
  documentId: string;
  status: DocStatus;
  jobId: string;
  deduplicated: boolean;
};

export type DocumentApplyCorrectionRequest = {
  documentId: string;
  correctedText: string;
  note?: string;
};

export type DocumentApplyCorrectionResponse = {
  documentId: string;
  versionId: string;
  version: number;
  status: DocStatus;
  jobId: string;
  contentSha256: string;
};

export type DocumentReprocessRequest = {
  documentId: string;
  note?: string;
};

export type DocumentReprocessResponse = {
  documentId: string;
  versionId: string;
  version: number;
  status: DocStatus;
  jobId: string;
};

export type DocumentListRequest = {
  matterId?: string;
  status?: DocStatus;
  limit?: number;
  cursor?: string;
};

export type DocumentItem = {
  id: string;
  tenantId: string;
  matterId: string;
  sourceKind: DocSourceKind;
  originalFilename: string;
  mimeType: string | undefined;
  byteSize: number | undefined;
  status: DocStatus;
  pageCount: number | undefined;
  ocrConfidence: string | undefined;
  createdAt: string;
  updatedAt: string;
};

export type DocumentListResponse = {
  items: DocumentItem[];
  nextCursor: string | null;
};

export type DocumentGetResponse = DocumentItem & {
  contentSha256: string | undefined;
  storageKey: string;
  processingJobId: string | undefined;
};

// SPEC-010 Part A — Document viewer: presigned download + citation spans
export type DocumentPresignDownloadRequest = {
  documentId: string;
};

export type DocumentPresignDownloadResponse = {
  documentId: string;
  downloadUrl: string;
  mimeType: string | undefined;
  originalFilename: string;
  expiresInSeconds: number;
};

export type CitationSpanItem = {
  id: string;
  documentId: string;
  chunkId: string | undefined;
  page: number | undefined;
  snippet: string | undefined;
  verification: "unverified" | "verified" | "refuted";
  createdAt: string;
};

export type CitationListRequest = {
  documentId?: string;
  aiRunId?: string;
  limit?: number;
  cursor?: string;
};

export type CitationListResponse = {
  items: CitationSpanItem[];
  nextCursor: string | null;
};

// SPEC-011 §5 — Batch document import
export type BatchDocumentFile = {
  filename: string;
  mime: string;
  byteSize: number;
};

export type BatchDocumentImportRequest = {
  matterId: string;
  files: BatchDocumentFile[];
};

export type BatchDocumentImportFileResult = {
  filename: string;
  documentId: string;
  uploadUrl: string;
  storageKey: string;
  status: "pending" | "failed";
  error?: string;
};

export type BatchDocumentImportResponse = {
  batchId: string;
  matterId: string | undefined;
  results: BatchDocumentImportFileResult[];
  totalFiles: number;
  successCount: number;
  failedCount: number;
};

export type BatchDocumentCommitRequest = {
  batchId: string;
  matterId: string;
  commits: { documentId: string; sha256: string }[];
};

export type BatchDocumentCommitFileResult = {
  documentId: string;
  filename: string;
  status: DocStatus;
  jobId: string | undefined;
  deduplicated: boolean;
  error?: string;
};

export type BatchDocumentCommitResponse = {
  batchId: string;
  results: BatchDocumentCommitFileResult[];
  totalFiles: number;
  successCount: number;
  failedCount: number;
  deduplicatedCount: number;
};

export type DashboardMetric = {
  label: string;
  value: string;
};

export type WorkQueueItem = {
  id: string;
  title: string;
  owner: string;
  status: string;
  risk: "normal" | "high";
};

// SPEC-002 §7.10 dashboard.summary
export type DashboardResponse = {
  metrics: DashboardMetric[];
  workQueue: WorkQueueItem[];
  recentMatters: Matter[];
  jobs: Job[];
};

// Slice 6 — reporting overview for tenant operations/compliance
export type ReportsOverviewResponse = {
  generatedAt: string;
  matters: {
    open: number;
    waiting: number;
    closed: number;
    archived: number;
  };
  deadlines: {
    atRisk: number;
    needsReview: number;
    overdue: number;
  };
  uyap: {
    awaitingConfirmation: number;
    failed: number;
  };
  finance: {
    currency: "TRY";
    feeKurus: number;
    expenseKurus: number;
    collectionKurus: number;
    adjustmentKurus: number;
    reversalKurus: number;
    netKurus: number;
  };
  compliance: {
    activeRetentionPolicies: number;
    pendingComplianceJobs: number;
    lastBackupAt: string | null;
    lastRestoreDrillAt: string | null;
  };
};

// Slice 6 — detailed reports

export type DeadlineRiskBand = "overdue" | "today" | "t1" | "t3" | "t7" | "normal";

export type DeadlineRiskItem = {
  id: string;
  label: string;
  matterId: string;
  matterTitle: string;
  dueAt: string;
  band: DeadlineRiskBand;
  source: string;
  confirmation: "confirmed" | "needs_review";
  completed: boolean;
};

export type DeadlineRiskReportResponse = {
  generatedAt: string;
  summary: Record<DeadlineRiskBand, number>;
  items: DeadlineRiskItem[];
};

export type StaffWorkloadItem = {
  userId: string;
  displayName: string;
  role: string;
  openMatters: number;
  pendingTasks: number;
  upcomingHearings: number;
  atRiskDeadlines: number;
};

export type StaffWorkloadReportResponse = {
  generatedAt: string;
  items: StaffWorkloadItem[];
  totals: {
    openMatters: number;
    pendingTasks: number;
    upcomingHearings: number;
    atRiskDeadlines: number;
  };
};

export type ClientPortfolioItem = {
  clientId: string;
  displayName: string;
  kind: string;
  totalMatters: number;
  openMatters: number;
  waitingMatters: number;
  closedMatters: number;
  totalDeadlineKurus: number;
  lastMatterTitle: string | null;
  lastMatterUpdatedAt: string | null;
};

export type ClientPortfolioReportResponse = {
  generatedAt: string;
  items: ClientPortfolioItem[];
  totals: {
    totalClients: number;
    totalMatters: number;
    openMatters: number;
  };
};

export const mockDashboard: DashboardResponse = {
  metrics: [
    { label: "Açık dava", value: "84" },
    { label: "Bugünkü duruşma", value: "5" },
    { label: "Riskli süre", value: "7" },
    { label: "Onay bekleyen UYAP işi", value: "3" },
  ],
  workQueue: [
    {
      id: "wq-1",
      title: "Duruşma hazırlığı: 3 dosyada eksik dilekçe",
      owner: "Avukat incelemesi",
      status: "Riskli",
      risk: "high",
    },
    {
      id: "wq-2",
      title: "UYAP belge gönderimi kullanıcı onayı bekliyor",
      owner: "Operasyon",
      status: "Onay bekliyor",
      risk: "normal",
    },
  ],
  recentMatters: [],
  jobs: [],
};

// SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)

export type KararlarSearchRequest = {
  court: CourtSource;
  keywords: string;
  daire?: string;
  dateFrom?: string;
  dateTo?: string;
  exactPhrase?: string;
  page?: number;
};

export type KararlarSearchResponse = {
  items: LegalDecision[];
  total?: number;
  page: number;
};

export type KararlarGetDecisionRequest = {
  decisionId: string;
  court: CourtSource;
};

export type KararlarGetDecisionResponse = DecisionText;

export type KararlarSearchMevzuatRequest = {
  kanun?: string;
  madde?: string;
  query?: string;
};

export type KararlarSearchMevzuatResponse = LegislationText;

export type KararlarPinPrecedentRequest = {
  decisionId: string;
  court: CourtSource;
  daire?: string;
  date?: string;
  esasNo?: string;
  kararNo?: string;
  snippet: string;
  sourceUrl?: string;
  matterId?: string;
};

export type KararlarPinPrecedentResponse = {
  id: string;
  pinned: true;
  createdAt: string;
};

export type KararlarListPinnedRequest = ListParams & {
  matterId?: string;
  court?: CourtSource;
};

export type KararlarListPinnedResponse = Page<PinnedPrecedent>;

export type KararlarUnpinPrecedentRequest = {
  id: string;
};

export type KararlarUnpinPrecedentResponse = { deleted: true };

// --- AI Workspace (SPEC-004) ---

export type AiMode = "qa" | "draft" | "missing_doc_check";

export type AiAskRequest = {
  matterId?: string;
  mode: AiMode;
  message: string;
  options?: {
    draftType?: string;
    maxChunks?: number;
  };
};

export type AiCitation = {
  documentId: string;
  chunkId?: string;
  page?: number;
  snippet: string;
  verification: AiVerification;
};

export type AiAskResponse = {
  runId: string;
  status: "answered" | "rejected";
  answer?: string;
  citations: AiCitation[];
  claims: AiClaimResult[];
  confidence: number;
  verification: AiVerification;
  notice?: string;
  dataClass: AiDataClass;
  provider?: string;
  model?: string;
  masked: boolean;
  pendingConfirmation?: { tool: string; estimate: string };
};

export type AiClaimResult = {
  claimText: string;
  verification: AiVerification;
  reason?: string;
};

export type AiRunListItem = {
  id: string;
  matterId?: string;
  mode: AiMode;
  dataClass: AiDataClass;
  status: string;
  confidence?: string;
  provider?: string;
  model?: string;
  masked: boolean;
  createdAt: string;
};

export type AiRunListRequest = ListParams & {
  matterId?: string;
  mode?: AiMode;
};

export type AiRunListResponse = Page<AiRunListItem>;

export type AiRunGetResponse = {
  run: AiRunListItem & {
    userId: string;
    answer?: string;
    promptTokens?: number;
    completionTokens?: number;
    processingBasisId?: string;
    consentId?: string;
    updatedAt: string;
  };
  claims: AiClaim[];
  citations: CitationSpan[];
};

// SPEC-004 §6c — Masking preview
export type AiMaskPreviewRequest = {
  message: string;
  matterId?: string;
};

export type MaskPreviewEntry = {
  original: string;
  placeholder: string;
  type: string;
};

export type AiMaskPreviewResponse = {
  dataClass: "public" | "private";
  masked: string;
  maskMap: MaskPreviewEntry[];
  confidence: number;
  piiTypes: Array<{ type: string; count: number }>;
  routingHint: "external_masked" | "local_only" | "public";
  thresholdPassed: boolean;
};

// --- SPEC-014 §10 — Template CRUD ---

export type TemplateItem = {
  id: string;
  tenantId: string | null;
  name: string;
  category: string;
  body: string;
  variables: Record<string, unknown>;
  jurisdiction?: string;
  version: number;
  isActive: boolean;
  lawyerReviewed: boolean;
  riskLevel: "low" | "medium" | "high";
  schema?: Record<string, unknown>;
  status:
    | "draft_internal"
    | "lawyer_review_pending"
    | "lawyer_reviewed"
    | "active"
    | "deprecated"
    | "archived";
  reviewingLawyer?: Record<string, unknown>;
  reviewedAt?: string;
  createdAt: string;
  updatedAt: string;
};

export type TemplateSampleReview = {
  sampleId: string;
  templateKey?: string;
  anonymized: boolean;
  approved: boolean;
  reviewedAt: string;
  caveat?: string;
};

export type TemplateReviewMetadata = {
  name: string;
  baroSicilNo?: string;
  internalReviewerId?: string;
  reviewDate: string;
  version: number;
  scope: string;
  legalSources: string[];
  changeNote: string;
  approvedAiSections: string[];
  approvedNeverAiFields: string[];
  exportGateApproval: boolean;
  validatorTestsPassed?: boolean;
  uyapExportTested?: boolean;
  sampleReviews?: TemplateSampleReview[];
  caveat?: string;
};

export type TemplateListRequest = ListParams & {
  category?: string;
  isActive?: boolean;
  status?:
    | "draft_internal"
    | "lawyer_review_pending"
    | "lawyer_reviewed"
    | "active"
    | "deprecated"
    | "archived";
  riskLevel?: "low" | "medium" | "high";
};

export type TemplateListResponse = Page<TemplateItem>;

export type TemplateGetRequest = {
  id: string;
};

export type TemplateGetResponse = TemplateItem;

export type TemplateCreateRequest = {
  name: string;
  category: string;
  body: string;
  variables?: Record<string, unknown>;
  jurisdiction?: string;
  riskLevel?: "low" | "medium" | "high";
  schema?: Record<string, unknown>;
};

export type TemplateCreateResponse = TemplateItem;

export type TemplateUpdateRequest = {
  id: string;
  name?: string;
  category?: string;
  body?: string;
  variables?: Record<string, unknown>;
  jurisdiction?: string;
  isActive?: boolean;
  riskLevel?: "low" | "medium" | "high";
  schema?: Record<string, unknown>;
  status?:
    | "draft_internal"
    | "lawyer_review_pending"
    | "lawyer_reviewed"
    | "active"
    | "deprecated"
    | "archived";
  lawyerReviewed?: boolean;
  reviewingLawyer?: TemplateReviewMetadata;
  reviewedAt?: string;
};

export type TemplateUpdateResponse = TemplateItem;

export type TemplateCloneRequest = {
  sourceId: string;
  name: string;
};

export type TemplateCloneResponse = TemplateItem;

export type TemplateRenderRequest = {
  templateId: string;
  matterId?: string;
  bindings?: Record<string, string>;
};

export type TemplateRenderResponse = {
  filled: string;
  missing: string[];
  aiSections: string[];
};

export type TemplateExportRequest = {
  templateId: string;
  format: "docx" | "pdf" | "udf";
  matterId?: string;
  bindings?: Record<string, string>;
};

export type TemplateExportResponse = {
  jobId: string;
  status: "queued";
};

// --- SPEC-013 — Deadline engine ---

export type DeadlineComputeRequest = {
  matterId?: string;
  jurisdiction: "HMK" | "CMK" | "IYUK" | "IIK" | "custom";
  ruleKey: string;
  triggerEvent:
    | "tebligat"
    | "tefhim"
    | "gerekceli_karar_tebligi"
    | "ilan"
    | "ogrenme"
    | "mahkeme_karari";
  triggerDate: string;
  assumptions?: {
    courtGrantedExtensionDays?: number;
    judicialVacationApplicableOverride?: boolean;
    specialProcedureCode?: string;
  };
};

export type DeadlineComputeResponse = {
  dueDate: string;
  ruleVersionId: string;
  confidenceLevel: "lawyer_validated" | "lawyer_draft" | "system_estimate";
  requiresLawyerReview: boolean;
  basis: string;
  steps: string[];
  warnings: string[];
};

export type DeadlineCreateFromComputationRequest = {
  matterId: string;
  label: string;
  jurisdiction: "HMK" | "CMK" | "IYUK" | "IIK" | "custom";
  ruleKey: string;
  triggerEvent:
    | "tebligat"
    | "tefhim"
    | "gerekceli_karar_tebligi"
    | "ilan"
    | "ogrenme"
    | "mahkeme_karari";
  triggerDate: string;
  assumptions?: {
    courtGrantedExtensionDays?: number;
    judicialVacationApplicableOverride?: boolean;
    specialProcedureCode?: string;
  };
};

export type DeadlineCreateFromComputationResponse = {
  id: string;
  dueDate: string;
  confirmation: "needs_review";
  ruleVersionId: string;
};

export type DeadlineOverrideRequest = {
  deadlineId: string;
  overrideKind:
    | "trigger_date"
    | "trigger_event"
    | "rule_version"
    | "extension_days"
    | "judicial_vacation_applicability"
    | "special_procedure";
  newValue: string;
  reason: string;
  legalBasis?: string;
};

export type DeadlineOverrideResponse = {
  id: string;
  deadlineId: string;
  beforeDueDate: string;
  afterDueDate: string;
  createdAt: string;
};

export type LegalRuleListRequest = {
  jurisdiction?: "HMK" | "CMK" | "IYUK" | "IIK" | "custom";
  ruleKey?: string;
  status?: "draft" | "active" | "deprecated";
};

export type LegalRuleListResponse = {
  items: Array<{
    id: string;
    ruleKey: string;
    jurisdiction: "HMK" | "CMK" | "IYUK" | "IIK" | "custom";
    procedureType?: string;
    triggerEvent: string;
    durationValue: number;
    durationUnit: "day" | "week" | "month" | "year" | "working_day";
    countingMethod: "calendar" | "working";
    judicialVacationPolicy: string;
    legalBasis: string;
    effectiveFrom: string;
    effectiveTo?: string;
    status: "draft" | "active" | "deprecated";
    requiresLawyerReview: boolean;
    confidenceLevel: "lawyer_validated" | "lawyer_draft" | "system_estimate";
    sourceRef?: string;
  }>;
};

export type HolidayListRequest = {
  year?: number;
  type?: "official_holiday" | "judicial_vacation" | "icra_special" | "weekend_override";
};

export type HolidayListResponse = {
  items: Array<{
    id: string;
    date: string;
    name: string;
    type: "official_holiday" | "judicial_vacation" | "icra_special" | "weekend_override";
    year: number;
    sourceRef?: string;
  }>;
};

// --- SPEC-007 §5 — Backup status ---

export type BackupStatusResponse = {
  lastBackup: {
    occurredAt: string | null;
    success: boolean;
    detail: string | null;
  };
  lastRestoreDrill: {
    occurredAt: string | null;
    success: boolean;
    detail: string | null;
  };
};

// --- KVKK compliance (SPEC-001 §6.9, launch-blockers L6/L7) ---

export type TenantExportResponse = {
  jobId: string;
  status: "queued";
};

export type TenantShredRequest = {
  confirmToken?: string;
};

export type TenantShredResponse = {
  confirmToken?: string;
  jobId?: string;
  status: "confirmation_required" | "queued";
};

export type RetentionResourceType =
  | "client"
  | "matter"
  | "party"
  | "court_file"
  | "hearing"
  | "deadline"
  | "task"
  | "note"
  | "document"
  | "enforcement_file"
  | "pinned_precedent";

export type RetentionPolicyItem = {
  id: string;
  resourceType: RetentionResourceType;
  retainDays: number | null;
  action: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type RetentionPolicyListResponse = {
  items: RetentionPolicyItem[];
};

export type RetentionPolicyCreateRequest = {
  resourceType: RetentionResourceType;
  retainDays?: number;
  action?: string;
};

export type RetentionPolicyCreateResponse = RetentionPolicyItem;

export type RetentionPolicyUpdateRequest = {
  id: string;
  retainDays?: number;
  action?: string;
  isActive?: boolean;
};

export type RetentionPolicyUpdateResponse = RetentionPolicyItem;

export type RetentionPolicyDeleteRequest = {
  id: string;
};

export type RetentionPolicyDeleteResponse = { deleted: true };

export type RetentionRunResponse = {
  jobId: string;
  status: "queued";
};

// --- KVKK m.10 — Privacy notices (aydınlatma & açık rıza) (launch-blocker L2) ---

export type NoticeKind = "aydinlatma" | "acik_riza";

export type PrivacyNoticeItem = {
  id: string;
  tenantId: string | null;
  kind: NoticeKind;
  scope: string | null;
  title: string;
  body: string;
  version: number;
  isActive: boolean;
  publishedAt: string | null;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PrivacyNoticeGetRequest = {
  kind: NoticeKind;
  scope?: string;
};

export type PrivacyNoticeGetResponse = PrivacyNoticeItem;

export type PrivacyNoticeListRequest = {
  kind?: NoticeKind;
  scope?: string;
  includeInactive?: boolean;
};

export type PrivacyNoticeListResponse = {
  items: PrivacyNoticeItem[];
};

export type PrivacyNoticeCreateRequest = {
  kind: NoticeKind;
  scope?: string;
  title: string;
  body: string;
};

export type PrivacyNoticeCreateResponse = PrivacyNoticeItem;

export type PrivacyNoticeUpdateRequest = {
  id: string;
  title?: string;
  body?: string;
  isActive?: boolean;
};

export type PrivacyNoticeUpdateResponse = PrivacyNoticeItem;

// --- L5 — Processor registry + subprocessor chain + transfer register ---

export type Subprocessor = {
  name: string;
  country: string;
  role: string;
  transferBasis: string;
};

export type ProcessorRegistryItem = {
  id: string;
  tenantId: string | null;
  name: string;
  serviceKind: string;
  role: string;
  country: string | null;
  region: string | null;
  dpaRef: string | null;
  transferBasis: string;
  standardContractType: string | null;
  standardContractRef: string | null;
  subprocessorChain: Subprocessor[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ProcessorListRequest = {
  includeInactive?: boolean;
};

export type ProcessorListResponse = {
  items: ProcessorRegistryItem[];
};

export type ProcessorCreateRequest = {
  name: string;
  serviceKind: string;
  role: string;
  country?: string;
  region?: string;
  dpaRef?: string;
  transferBasis: string;
  standardContractType?: string;
  standardContractRef?: string;
  subprocessorChain?: Subprocessor[];
};

export type ProcessorCreateResponse = ProcessorRegistryItem;

export type ProcessorUpdateRequest = {
  id: string;
  name?: string;
  serviceKind?: string;
  role?: string;
  country?: string;
  region?: string;
  dpaRef?: string;
  transferBasis?: string;
  standardContractType?: string;
  standardContractRef?: string;
  subprocessorChain?: Subprocessor[];
  isActive?: boolean;
};

export type ProcessorUpdateResponse = ProcessorRegistryItem;

// --- KVKK consent management (Mode 2 production hardening) ---

export type ConsentScope =
  | "cloud_ai_processing"
  | "cloud_ai_cross_border_transfer"
  | "cloud_ocr_processing"
  | "cloud_ocr_cross_border_transfer"
  | "cloud_storage_cross_border_transfer"
  | "special_category_processing"
  | "marketing"
  | "product_analytics_optional";

export type ConsentRecord = {
  id: string;
  tenantId: string;
  subjectClientId: string | null;
  scope: ConsentScope;
  granted: boolean;
  grantedByUserId: string;
  grantedAt: string;
  revokedAt: string | null;
  textRef: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ConsentListRequest = {
  subjectClientId?: string;
  scope?: ConsentScope;
  granted?: boolean;
  includeRevoked?: boolean;
};

export type ConsentListResponse = {
  items: ConsentRecord[];
};

export type ConsentGrantRequest = {
  subjectClientId?: string;
  scope: ConsentScope;
  textRef?: string;
};

export type ConsentGrantResponse = ConsentRecord;

export type ConsentRevokeRequest = {
  id: string;
};

export type ConsentRevokeResponse = ConsentRecord;

// --- KVKK processing basis management (Mode 2 production hardening) ---

export type LegalBasis =
  | "explicit_consent"
  | "law_explicitly_provided"
  | "vital_interests"
  | "contract"
  | "legal_obligation"
  | "made_public_by_data_subject"
  | "establish_exercise_defense_claims"
  | "legitimate_interest"
  | "special_category_explicit_consent"
  | "special_category_legal_basis"
  | "not_personal_data"
  | "other_do_not_use_without_legal_review";

export type TransferBasis =
  | "none"
  | "not_personal_data"
  | "adequacy_decision"
  | "standard_contract_controller_to_controller"
  | "standard_contract_controller_to_processor"
  | "standard_contract_processor_to_processor"
  | "standard_contract_processor_to_controller"
  | "bcr"
  | "undertaking_board_permission"
  | "public_body_agreement_board_permission"
  | "exceptional_explicit_consent_informed_risks"
  | "exceptional_contract_with_data_subject"
  | "exceptional_contract_for_data_subject_benefit"
  | "exceptional_overriding_public_interest"
  | "exceptional_claims"
  | "exceptional_vital_interests"
  | "exceptional_public_register"
  | "other_do_not_use_without_legal_review";

export type ProcessingBasisRecord = {
  id: string;
  tenantId: string;
  subjectClientId: string | null;
  purpose: string;
  processorId: string | null;
  legalBasis: LegalBasis;
  transferBasis: TransferBasis;
  dataRegion: string | null;
  policyVersion: string;
  consentId: string | null;
  validFrom: string;
  validUntil: string | null;
  revokedAt: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProcessingBasisListRequest = {
  purpose?: string;
  subjectClientId?: string;
  processorId?: string;
  includeRevoked?: boolean;
};

export type ProcessingBasisListResponse = {
  items: ProcessingBasisRecord[];
};

export type ProcessingBasisCreateRequest = {
  subjectClientId?: string;
  purpose: string;
  processorId?: string;
  legalBasis: LegalBasis;
  transferBasis: TransferBasis;
  dataRegion?: string;
  policyVersion: string;
  consentId?: string;
  validUntil?: string;
  notes?: string;
};

export type ProcessingBasisCreateResponse = ProcessingBasisRecord;

export type ProcessingBasisRevokeRequest = {
  id: string;
};

export type ProcessingBasisRevokeResponse = ProcessingBasisRecord;

// SPEC-003 §4 — UYAP Portal Extension contracts (hybrid extension + helper)
// The browser extension operates in the lawyer's authenticated UYAP session.
// It sends structured snapshots to the native helper via Chrome Native Messaging.

export type UyapPageType =
  | "unknown"
  | "login"
  | "dashboard"
  | "case_search"
  | "case_detail"
  | "hearings"
  | "documents"
  | "document_upload"
  | "safahat";

export type UyapTextBlock = {
  label: string;
  value: string;
};

export type UyapTableData = {
  title: string;
  headers: string[];
  rows: string[][];
};

export type UyapPageSnapshot = {
  source: "UYAP";
  pageType: UyapPageType;
  url: string;
  capturedAt: string;
  visibleTextBlocks: UyapTextBlock[];
  tables: UyapTableData[];
};

export type UyapAdapterAction =
  | { type: "search_case"; caseNumber: string }
  | { type: "open_document"; documentId: string }
  | { type: "download_document"; documentId: string }
  | { type: "upload_file"; fileRef: string }
  | { type: "submit_after_user_confirmation" };

export type UyapActionResult = {
  ok: boolean;
  data?: Record<string, unknown>;
  errorCode?: string;
  reason?: string;
};

export type ExtensionMessage =
  | { kind: "ping" }
  | { kind: "detect_session" }
  | { kind: "get_snapshot"; pageType?: UyapPageType; snapshot?: UyapPageSnapshot }
  | { kind: "perform_action"; action: UyapAdapterAction };

export type HelperResponse =
  | { kind: "pong" }
  | { kind: "session_status"; active: boolean; pageType: UyapPageType }
  | { kind: "snapshot"; snapshot: UyapPageSnapshot }
  | { kind: "action_result"; result: UyapActionResult }
  | { kind: "error"; code: string; reason: string };

export type ExtensionMessageEnvelope = {
  id: string;
  message: ExtensionMessage;
};

export type HelperResponseEnvelope = {
  id: string;
  response: HelperResponse;
};

// SPEC-003 §4 — UYAP sync review (extension → helper → API → web approval)
export type UyapSyncDiff = {
  field: string;
  uyapValue: string;
  localValue: string | null;
  action: "add" | "update" | "noop";
};

export type UyapSyncReview = {
  id: string;
  snapshot: UyapPageSnapshot;
  matterId: string | null;
  diffs: UyapSyncDiff[];
  status: "pending_review" | "approved" | "rejected" | "auto_applied";
};

export type UyapSyncReviewRequest = {
  matterId?: string;
  snapshot: UyapPageSnapshot;
};

export type UyapSyncReviewResponse = {
  review: UyapSyncReview;
};

export type UyapSyncReviewListRequest = {
  matterId?: string;
  status?: UyapSyncReview["status"];
  limit?: number;
};

export type UyapSyncReviewListResponse = {
  items: UyapSyncReview[];
};

export type UyapSyncReviewResolveRequest = {
  reviewId?: string;
  matterId?: string;
  snapshot?: UyapPageSnapshot;
};

export type UyapSyncReviewResolveResponse = {
  status: "approved" | "rejected";
  applied?: {
    courtFileId?: string;
    partyIds?: string[];
    hearingIds?: string[];
  };
};

export * from "./deadline-production-gates";
export * from "./route-registry";
export * from "./schemas";
export * from "./spec-map";
export * from "./template-activation-gates";
