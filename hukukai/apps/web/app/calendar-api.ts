import type {
  DeadlineAddResponse,
  DeadlineListResponse,
  HearingAddResponse,
  HearingListResponse,
  MatterListResponse,
} from "@hukukai/contracts";
import { revalidatePath } from "next/cache";
import { formString, isApiFailure, requestApi } from "./api-client";
import type { AsyncScreen } from "./frontend-contracts";

export type DeadlineIndexData = {
  matters: MatterListResponse["items"];
  deadlines: DeadlineListResponse["items"];
};

export type HearingIndexData = {
  matters: MatterListResponse["items"];
  hearings: HearingListResponse["items"];
};

function permissionOrApi<T>(
  failure: { kind: "permission_denied"; permission: string } | { kind: "api_unavailable" },
): AsyncScreen<T> {
  return failure.kind === "permission_denied"
    ? { state: "permission_denied", requiredPermission: failure.permission }
    : { state: "api_unavailable", retryLabel: "Tekrar dene" };
}

export async function getDeadlineIndexScreen(): Promise<AsyncScreen<DeadlineIndexData>> {
  const [mattersResult, deadlinesResult] = await Promise.all([
    requestApi<MatterListResponse>("/api/matter.list?limit=100", { permission: "matter:read" }),
    requestApi<DeadlineListResponse>("/api/deadline.list?limit=100&onlyOpen=true", {
      permission: "matter:read",
    }),
  ]);

  if (isApiFailure(mattersResult)) return permissionOrApi(mattersResult);
  if (isApiFailure(deadlinesResult)) return permissionOrApi(deadlinesResult);

  if (mattersResult.items.length === 0 && deadlinesResult.items.length === 0) {
    return { state: "empty", title: "Henüz süre yok", actionLabel: "Dava ve süre ekle" };
  }

  return {
    state: "ready",
    data: { matters: mattersResult.items, deadlines: deadlinesResult.items },
  };
}

export async function getHearingIndexScreen(): Promise<AsyncScreen<HearingIndexData>> {
  const [mattersResult, hearingsResult] = await Promise.all([
    requestApi<MatterListResponse>("/api/matter.list?limit=100", { permission: "matter:read" }),
    requestApi<HearingListResponse>("/api/hearing.list?limit=100", { permission: "matter:read" }),
  ]);

  if (isApiFailure(mattersResult)) return permissionOrApi(mattersResult);
  if (isApiFailure(hearingsResult)) return permissionOrApi(hearingsResult);

  if (mattersResult.items.length === 0 && hearingsResult.items.length === 0) {
    return { state: "empty", title: "Henüz duruşma yok", actionLabel: "Dava ve duruşma ekle" };
  }

  return {
    state: "ready",
    data: { matters: mattersResult.items, hearings: hearingsResult.items },
  };
}

export async function addDeadlineAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const label = formString(formData, "label");
  const dueAt = formString(formData, "dueAt");

  if (!matterId || !label || !dueAt) return;

  const result = await requestApi<DeadlineAddResponse>("/api/deadline.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      label,
      dueAt,
      basis: formString(formData, "basis"),
      source: formString(formData, "source") ?? "manual",
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/sureler");
    revalidatePath("/");
  }
}

export async function addHearingAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const scheduledAt = formString(formData, "scheduledAt");

  if (!matterId || !scheduledAt) return;

  const result = await requestApi<HearingAddResponse>("/api/hearing.add", {
    method: "POST",
    permission: "matter:write",
    body: {
      matterId,
      scheduledAt,
      location: formString(formData, "location"),
      kind: formString(formData, "kind"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/durusmalar");
    revalidatePath("/");
  }
}
