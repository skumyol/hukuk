import type {
  DocumentListResponse,
  DocumentReprocessResponse,
  DocumentItem,
} from "@hukukai/contracts";
import { revalidatePath } from "next/cache";
import { formString, isApiFailure, requestApi } from "./api-client";

export async function fetchDocumentList(matterId: string): Promise<DocumentItem[]> {
  const result = await requestApi<DocumentListResponse>(
    `/api/document.list?matterId=${matterId}&limit=100`,
    { permission: "matter:read" },
  );
  if (isApiFailure(result)) return [];
  return result.items;
}

export async function reprocessDocumentAction(formData: FormData): Promise<void> {
  "use server";

  const matterId = formString(formData, "matterId");
  const documentId = formString(formData, "documentId");

  if (!matterId || !documentId) return;

  const result = await requestApi<DocumentReprocessResponse>("/api/document.reprocess", {
    method: "POST",
    permission: "matter:write",
    body: { documentId },
  });

  if (!isApiFailure(result)) {
    revalidatePath(`/davalar/${matterId}/belgeler`);
  }
}
