import type {
  ClientCreateResponse,
  ClientListResponse,
  MatterCreateResponse,
  MatterListResponse,
} from "@hukukai/contracts";
import type { MatterKind } from "@hukukai/domain";
import { revalidatePath } from "next/cache";
import { formString, isApiFailure, requestApi } from "./api-client";
import type { AsyncScreen } from "./frontend-contracts";

export type MatterIndexData = {
  clients: ClientListResponse["items"];
  matters: MatterListResponse["items"];
};

export async function getMatterIndexScreen(): Promise<AsyncScreen<MatterIndexData>> {
  const [clientsResult, mattersResult] = await Promise.all([
    requestApi<ClientListResponse>("/api/client.list?limit=100", { permission: "client:read" }),
    requestApi<MatterListResponse>("/api/matter.list?limit=100", { permission: "matter:read" }),
  ]);

  if (isApiFailure(clientsResult)) {
    return clientsResult.kind === "permission_denied"
      ? { state: "permission_denied", requiredPermission: clientsResult.permission }
      : { state: "api_unavailable", retryLabel: "Tekrar dene" };
  }

  if (isApiFailure(mattersResult)) {
    return mattersResult.kind === "permission_denied"
      ? { state: "permission_denied", requiredPermission: mattersResult.permission }
      : { state: "api_unavailable", retryLabel: "Tekrar dene" };
  }

  if (clientsResult.items.length === 0 && mattersResult.items.length === 0) {
    return { state: "empty", title: "Henüz müvekkil veya dava yok", actionLabel: "İlk kaydı aç" };
  }

  return {
    state: "ready",
    data: {
      clients: clientsResult.items,
      matters: mattersResult.items,
    },
  };
}

export async function createClientAction(formData: FormData): Promise<void> {
  "use server";

  const displayName = formString(formData, "displayName");
  const kind = formString(formData, "kind");

  if (!displayName || (kind !== "person" && kind !== "organization")) {
    return;
  }

  const result = await requestApi<ClientCreateResponse>("/api/client.create", {
    method: "POST",
    permission: "client:write",
    body: {
      kind,
      displayName,
      email: formString(formData, "email"),
      phone: formString(formData, "phone"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/davalar");
  }
}

export async function createMatterAction(formData: FormData): Promise<void> {
  "use server";

  const clientId = formString(formData, "clientId");
  const title = formString(formData, "title");
  const kind = formString(formData, "kind") as MatterKind | undefined;

  if (!clientId || !title || !kind) {
    return;
  }

  const result = await requestApi<MatterCreateResponse>("/api/matter.create", {
    method: "POST",
    permission: "matter:write",
    body: {
      clientId,
      title,
      kind,
      referenceCode: formString(formData, "referenceCode"),
      openedOn: formString(formData, "openedOn"),
    },
  });

  if (!isApiFailure(result)) {
    revalidatePath("/davalar");
  }
}
