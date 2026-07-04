// Domain types — mirror docs/specs/001-data-model.md (the SQL schema is the source of truth).
// Keep field names/enums aligned with SPEC-001; money is integer kuruş (ADR-007), never float.

export type UUID = string;
export type ISODateTime = string;

/** Integer kuruş on the wire; bigint in DB/domain (ADR-007). Safe: kuruş ≤ 2^53. */
export type Money = { amountKurus: number; currency: "TRY" };

export type PackageCode = "starter" | "growth" | "enterprise";
export type UserRole = "admin" | "avukat" | "katip" | "stajyer" | "muhasebe";
export type MatterKind = "litigation" | "advisory" | "mediation" | "enforcement";
export type MatterStatus = "open" | "waiting" | "closed" | "archived";
export type ClientKind = "person" | "organization";
export type PartyRole =
  | "davaci"
  | "davali"
  | "vekil"
  | "muvekkil"
  | "ucuncu_kisi"
  | "tanik"
  | "bilirkisi";
export type JudicialBranch =
  | "hukuk"
  | "ceza"
  | "idare"
  | "vergi"
  | "icra"
  | "anayasa"
  | "bolge_adliye"
  | "yargitay"
  | "danistay";
export type DeadlineSource = "manual" | "uyap" | "uets" | "ai_suggested";
export type DeadlineConfirmation = "confirmed" | "needs_review";
export type TaskStatus = "todo" | "in_progress" | "blocked" | "done" | "cancelled";
export type NoteType = "legal_source" | "operational";
export type DocStatus =
  | "uploaded"
  | "processing"
  | "ready"
  | "needs_review"
  | "failed"
  | "quarantined";
export type DocSourceKind = "upload" | "uyap" | "uets" | "generated";
export type AiVerification = "verified" | "warning" | "rejected" | "unverified";
export type AiDataClass = "public" | "private";
export type JobKind =
  | "document_process"
  | "uyap_portal_assist"
  | "uyap_document_send"
  | "uyap_query"
  | "uyap_kurumsal_ws"
  | "uets_ingest"
  | "ai_run"
  | "transcribe"
  | "export"
  | "backup";
export type JobStatus =
  | "draft"
  | "queued"
  | "awaiting_user"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";
export type ConsentScope = "cloud_ai" | "cloud_ocr" | "data_processing" | "marketing";
export type LegalBasis =
  | "explicit_consent"
  | "contract"
  | "legal_obligation"
  | "legitimate_interest"
  | "establish_exercise_defense_claims"
  | "public_data"
  | "other";
export type TransferBasis =
  | "none"
  | "explicit_consent"
  | "standard_contract"
  | "undertaking"
  | "bcr"
  | "adequacy"
  | "other_safeguard";
export type LedgerEntryType = "fee" | "expense" | "collection" | "adjustment" | "reversal";

export type Tenant = {
  id: UUID;
  name: string;
  dataRegion: "eu" | "tr";
  packageCode: PackageCode;
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type User = {
  id: UUID;
  tenantId: UUID;
  kratosId?: string;
  displayName: string;
  email: string;
  roles: UserRole[];
  isActive: boolean;
  lastLoginAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Client = {
  id: UUID;
  tenantId: UUID;
  kind: ClientKind;
  displayName: string;
  email?: string;
  phone?: string;
  address?: string;
  notes?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Matter = {
  id: UUID;
  tenantId: UUID;
  clientId: UUID;
  title: string;
  kind: MatterKind;
  status: MatterStatus;
  ownerUserId?: UUID;
  openedOn?: string;
  referenceCode?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Party = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  role: PartyRole;
  displayName: string;
  isClient: boolean;
  clientId?: UUID;
  contact?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type CourtFile = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  esasNo?: string;
  kararNo?: string;
  courtName?: string;
  courtUnit?: string;
  branch?: JudicialBranch;
  uyapFileRef?: string;
  openedOn?: string;
  status?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Hearing = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  courtFileId?: UUID;
  scheduledAt: ISODateTime;
  location?: string;
  kind?: string;
  outcome?: string;
  source: DeadlineSource;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Deadline = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  label: string;
  dueAt: ISODateTime;
  basis?: string;
  source: DeadlineSource;
  confirmation: DeadlineConfirmation;
  completedAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Task = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  title: string;
  status: TaskStatus;
  assigneeUserId?: UUID;
  dueAt?: ISODateTime;
  priority: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type Note = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  authorUserId: UUID;
  type: NoteType;
  body: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

// SPEC-001 §6.11 — Finance & ledger (ADR-007: money is integer kuruş, append-only ledger)

export type LedgerAccount = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  clientId?: UUID;
  name: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type LedgerEntry = {
  id: UUID;
  tenantId: UUID;
  accountId: UUID;
  entryType: LedgerEntryType;
  amountKurus: number;
  currency: string;
  occurredAt: ISODateTime;
  valueDate?: string;
  sourceRef?: string;
  memo?: string;
  createdByUserId?: UUID;
  reversalOfId?: UUID;
  createdAt: ISODateTime;
};

// SPEC-009 — Notifications & calendar

export type NotificationKind =
  | "deadline_due"
  | "hearing_soon"
  | "job_done"
  | "uyap_needs_confirm"
  | "document_processed";

export type Notification = {
  id: UUID;
  tenantId: UUID;
  userId: UUID;
  kind: NotificationKind;
  title: string;
  body: string;
  resourceType?: string;
  resourceId?: UUID;
  channels?: string[];
  readAt?: ISODateTime;
  createdAt: ISODateTime;
};

export type NotificationPref = {
  id: UUID;
  tenantId: UUID;
  userId: UUID;
  kind: string;
  inApp: boolean;
  email: boolean;
  sms: boolean;
  digest: "off" | "daily" | "weekly";
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type CalendarToken = {
  id: UUID;
  tenantId: UUID;
  userId: UUID;
  token: string;
  createdAt: ISODateTime;
  revokedAt?: ISODateTime;
};

export type Document = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  sourceKind: DocSourceKind;
  originalFilename: string;
  mimeType?: string;
  byteSize?: number;
  contentSha256?: string;
  storageKey: string;
  status: DocStatus;
  pageCount?: number;
  ocrConfidence?: string;
  uploadedByUserId?: UUID;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type AiRun = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  userId: UUID;
  mode: string;
  dataClass: AiDataClass;
  provider?: string;
  model?: string;
  region?: string;
  masked: boolean;
  confidence?: string;
  status?: string;
  answer?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

// Dormant in MVP (icra) — defined so dava→icra is additive (SPEC-001 §6.10). Money is kuruş.
export type EnforcementFile = {
  id: UUID;
  tenantId: UUID;
  matterId: UUID;
  creditorPartyId: UUID;
  debtorPartyId: UUID;
  principalKurus: number;
  stage: "preparation" | "submitted" | "served" | "collection" | "closed";
};

export type Job = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  kind: JobKind;
  status: JobStatus;
  requiresUserConfirmation: boolean;
  confirmedByUserId?: UUID;
  confirmedAt?: ISODateTime;
  attempts: number;
  maxAttempts?: number;
  idempotencyKey?: string;
  deadLetter: boolean;
  error?: string;
  resultRef?: string;
  cancelledAt?: ISODateTime;
  startedAt?: ISODateTime;
  finishedAt?: ISODateTime;
  lastHeartbeatAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type AuditEvent = {
  id: UUID;
  tenantId: UUID;
  actorUserId?: UUID;
  action: string;
  resourceType: string;
  resourceId?: UUID;
  occurredAt: ISODateTime;
  metadata?: Record<string, unknown>;
  prevHash?: string;
  rowHash?: string;
};

// SPEC-012 / D18 — Kararlar (İçtihat & Mevzuat)

export type CourtSource =
  | "yargitay"
  | "danistay"
  | "aym"
  | "emsal"
  | "uyusmazlik"
  | "bedesten";

export type LegalDecision = {
  id: string;
  court: CourtSource;
  daire?: string;
  date?: string;
  esasNo?: string;
  kararNo?: string;
  snippet: string;
  url?: string;
};

export type DecisionText = {
  id: string;
  court: CourtSource;
  markdown: string;
  url?: string;
};

export type LegislationText = {
  title: string;
  articleNo?: string;
  text: string;
  versionLabel?: string;
  sourceUrl?: string;
  fetchedAt: ISODateTime;
  staleWarning?: boolean;
};

export type PinnedPrecedent = {
  id: UUID;
  tenantId: UUID;
  matterId?: UUID;
  decisionId: string;
  court: CourtSource;
  daire?: string;
  date?: string;
  esasNo?: string;
  kararNo?: string;
  snippet: string;
  sourceUrl?: string;
  pinnedByUserId: UUID;
  createdAt: ISODateTime;
};

// SPEC-006 — Auth types
export type JwtClaims = {
  sub: string;
  tenant_id: string;
  roles: UserRole[];
  sid: string;
  iat: number;
  exp: number;
};

export type LoginResult = {
  accessToken: string;
  refreshToken: string;
  claims: JwtClaims;
};
