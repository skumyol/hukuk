export type ScreenLoadState =
  | "loading"
  | "ready"
  | "empty"
  | "permission_denied"
  | "api_unavailable"
  | "helper_unavailable"
  | "partial_data";

export type AsyncScreen<T> =
  | { state: "loading" }
  | { state: "ready"; data: T }
  | { state: "empty"; title: string; actionLabel?: string }
  | { state: "permission_denied"; requiredPermission: string }
  | { state: "api_unavailable"; retryLabel: string }
  | { state: "helper_unavailable"; helperActionLabel: string }
  | { state: "partial_data"; data: T; missing: string[] };

export type ConfirmationContract = {
  action: string;
  matter: string;
  document?: string;
  writesToUyap: boolean;
  actor: string;
  auditConsequence: string;
};

export type CitationContract = {
  label: string;
  document: string;
  page: string;
  confidence: "high" | "medium" | "low";
};
