import { requestApi, type ApiFailure } from "./api-client";
import type {
  PrivacyNoticeItem,
  PrivacyNoticeListResponse,
  PrivacyNoticeGetResponse,
  PrivacyNoticeCreateResponse,
  PrivacyNoticeUpdateResponse,
} from "@hukukai/contracts";

export async function getActiveNotice(
  kind: "aydinlatma" | "acik_riza",
  scope?: string,
): Promise<PrivacyNoticeGetResponse | ApiFailure> {
  const params = new URLSearchParams({ kind });
  if (scope) params.set("scope", scope);
  return requestApi<PrivacyNoticeGetResponse>(
    `/api/privacy_notice.get?${params.toString()}`,
    { permission: "matter:read" },
  );
}

export async function listNotices(params?: {
  kind?: "aydinlatma" | "acik_riza";
  scope?: string;
  includeInactive?: boolean;
}): Promise<PrivacyNoticeListResponse | ApiFailure> {
  const searchParams = new URLSearchParams();
  if (params?.kind) searchParams.set("kind", params.kind);
  if (params?.scope) searchParams.set("scope", params.scope);
  if (params?.includeInactive) searchParams.set("includeInactive", "true");
  return requestApi<PrivacyNoticeListResponse>(
    `/api/privacy_notice.list?${searchParams.toString()}`,
    { permission: "matter:read" },
  );
}

export async function createNotice(input: {
  kind: "aydinlatma" | "acik_riza";
  scope?: string;
  title: string;
  body: string;
}): Promise<PrivacyNoticeCreateResponse | ApiFailure> {
  return requestApi<PrivacyNoticeCreateResponse>("/api/privacy_notice.create", {
    method: "POST",
    body: input,
    permission: "admin:*",
  });
}

export async function updateNotice(input: {
  id: string;
  title?: string;
  body?: string;
  isActive?: boolean;
}): Promise<PrivacyNoticeUpdateResponse | ApiFailure> {
  return requestApi<PrivacyNoticeUpdateResponse>("/api/privacy_notice.update", {
    method: "POST",
    body: input,
    permission: "admin:*",
  });
}

export type { PrivacyNoticeItem };
