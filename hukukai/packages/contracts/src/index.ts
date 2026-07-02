// Shared API/RPC contracts — mirror docs/specs/002-api-contract-dava-core.md.
// dava-yönetimi is primary (icra is secondary/dormant), so the dashboard is dava-focused (SPEC-002 §7.10).
import type { Job, JwtClaims, LoginResult, Matter } from "@hukukai/domain";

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
