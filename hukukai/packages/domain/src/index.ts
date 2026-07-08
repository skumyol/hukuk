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
  | "backup"
  | "holiday_sync"
  | "tenant_export"
  | "tenant_shred"
  | "retention_sweep";
export type JobStatus =
  | "draft"
  | "queued"
  | "awaiting_user"
  | "running"
  | "succeeded"
  | "failed"
  | "cancelled";
export type ConsentScope =
  | "cloud_ai_processing"
  | "cloud_ai_cross_border_transfer"
  | "cloud_ocr_processing"
  | "cloud_ocr_cross_border_transfer"
  | "cloud_storage_cross_border_transfer"
  | "special_category_processing"
  | "marketing"
  | "product_analytics_optional";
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
export type LedgerEntryType = "fee" | "expense" | "collection" | "adjustment" | "reversal";
export type NoticeKind = "aydinlatma" | "acik_riza";

export type Subprocessor = {
  name: string;
  country: string;
  role: string;
  transferBasis: TransferBasis;
};

export type ProcessorRegistry = {
  id: UUID;
  tenantId: UUID | null;
  name: string;
  serviceKind: string;
  role: string;
  country: string | null;
  region: string | null;
  dpaRef: string | null;
  transferBasis: TransferBasis;
  standardContractType: string | null;
  standardContractRef: string | null;
  subprocessorChain: Subprocessor[];
  isActive: boolean;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type PrivacyNotice = {
  id: UUID;
  tenantId: UUID | null;
  kind: NoticeKind;
  scope: ConsentScope | null;
  title: string;
  body: string;
  version: number;
  isActive: boolean;
  publishedAt: ISODateTime | null;
  createdByUserId: UUID | null;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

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
  ruleVersionId?: UUID;
  computeSteps?: string[];
  warnings?: string[];
  isOverridden?: boolean;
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
  processingBasisId?: UUID;
  consentId?: UUID;
  promptTokens?: number;
  completionTokens?: number;
  confidence?: string;
  status?: string;
  answer?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type AiClaim = {
  id: UUID;
  tenantId: UUID;
  aiRunId: UUID;
  claimText: string;
  verification: AiVerification;
  reason?: string;
  createdAt: ISODateTime;
};

export type CitationSpan = {
  id: UUID;
  tenantId: UUID;
  aiRunId: UUID;
  documentId: UUID;
  chunkId?: UUID;
  page?: number;
  snippet?: string;
  verification: AiVerification;
  createdAt: ISODateTime;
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
  mfa_verified: boolean;
  iat: number;
  exp: number;
};

export type LoginResult = {
  accessToken: string;
  refreshToken: string;
  claims: JwtClaims;
};

// SPEC-013 — Deadline engine & legal calculators

export type Jurisdiction = "HMK" | "CMK" | "IYUK" | "IIK" | "custom";

export type TriggerEvent =
  | "tebligat"
  | "tefhim"
  | "gerekceli_karar_tebligi"
  | "ilan"
  | "ogrenme"
  | "mahkeme_karari";

export type DurationUnit = "day" | "week" | "month" | "year" | "working_day";

export type CountingMethod = "calendar" | "working";

export type JudicialVacationPolicy =
  | "hmk_extension"
  | "iyuk_extension"
  | "cmk_extension"
  | "does_not_apply"
  | "icra_special";

export type ConfidenceLevel = "lawyer_validated" | "lawyer_draft" | "system_estimate";

export type RuleStatus = "draft" | "active" | "deprecated";

export type HolidayType =
  | "official_holiday"
  | "judicial_vacation"
  | "icra_special"
  | "weekend_override";

export type LegalDeadlineRule = {
  id: UUID;
  ruleKey: string;
  jurisdiction: Jurisdiction;
  procedureType?: string;
  triggerEvent: TriggerEvent;
  durationValue: number;
  durationUnit: DurationUnit;
  countingMethod: CountingMethod;
  triggerDayIncluded: boolean;
  lastDayHolidayPolicy: "roll_forward" | "no_roll";
  judicialVacationPolicy: JudicialVacationPolicy;
  legalBasis: string;
  effectiveFrom: string;
  effectiveTo?: string;
  exceptions?: Record<string, unknown>;
  status: RuleStatus;
  requiresLawyerReview: boolean;
  confidenceLevel: ConfidenceLevel;
  sourceRef?: string;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};

export type LegalHoliday = {
  id: UUID;
  date: string;
  name: string;
  type: HolidayType;
  year: number;
  sourceRef?: string;
};

export type DeadlineOverrideKind =
  | "trigger_date"
  | "trigger_event"
  | "rule_version"
  | "extension_days"
  | "judicial_vacation_applicability"
  | "special_procedure";

export type DeadlineOverride = {
  id: UUID;
  tenantId: UUID;
  deadlineId: UUID;
  overrideKind: DeadlineOverrideKind;
  oldValue?: string;
  newValue: string;
  reason: string;
  legalBasis?: string;
  beforeDueDate: string;
  afterDueDate: string;
  actorUserId: UUID;
  createdAt: ISODateTime;
};

export type DeadlineComputeResult = {
  dueDate: string;
  ruleVersionId: UUID;
  confidenceLevel: ConfidenceLevel;
  requiresLawyerReview: boolean;
  basis: string;
  steps: string[];
  warnings: string[];
};

// SPEC-014 — Document templates (Dilekçe & Contracts)

export type TemplateRiskLevel = "low" | "medium" | "high";

export type TemplateStatus =
  | "draft_internal"
  | "lawyer_review_pending"
  | "lawyer_reviewed"
  | "active"
  | "deprecated"
  | "archived";

export type TemplateSchemaSection = {
  name: string;
  label: string;
  aiDraftable?: boolean;
  instructions?: string;
};

export type TemplateSchema = {
  sections?: TemplateSchemaSection[];
  recipientType?: string;
  tone?: string;
  legalReviewRequired?: boolean;
  exportGates?: string[];
};

export type ReviewingLawyer = {
  name: string;
  baroSicilNo?: string;
  reviewDate: string;
  version: number;
  scope?: string;
  legalSources?: string[];
  changeNote?: string;
  approvedAiSections?: string[];
  approvedNeverAiFields?: string[];
  exportGateApproval?: boolean;
  caveat?: string;
};

export type DocumentTemplate = {
  id: UUID;
  tenantId: UUID | null;
  name: string;
  category: string;
  body: string;
  variables: Record<string, unknown>;
  jurisdiction?: string;
  version: number;
  isActive: boolean;
  lawyerReviewed: boolean;
  riskLevel: TemplateRiskLevel;
  schema?: TemplateSchema;
  status: TemplateStatus;
  reviewingLawyer?: ReviewingLawyer;
  reviewedAt?: ISODateTime;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
};
