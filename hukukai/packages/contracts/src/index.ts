// Shared API/RPC contracts — mirror docs/specs/002-api-contract-dava-core.md.
// dava-yönetimi is primary (icra is secondary/dormant), so the dashboard is dava-focused (SPEC-002 §7.10).
import type {
  Client,
  ClientKind,
  CourtFile,
  Deadline,
  DeadlineConfirmation,
  DeadlineSource,
  Hearing,
  Job,
  JudicialBranch,
  JwtClaims,
  LoginResult,
  Matter,
  MatterKind,
  MatterStatus,
  Party,
  PartyRole,
  Task,
  TaskStatus,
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

export * from "./spec-map";
