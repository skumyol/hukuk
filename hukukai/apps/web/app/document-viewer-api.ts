import type {
  CitationListResponse,
  CitationSpanItem,
  DocumentPresignDownloadResponse,
} from "@hukukai/contracts";
import { isApiFailure, requestApi } from "./api-client";

export async function fetchPresignDownload(
  documentId: string,
): Promise<DocumentPresignDownloadResponse | null> {
  const result = await requestApi<DocumentPresignDownloadResponse>(
    "/api/document.presignDownload",
    {
      method: "POST",
      body: { documentId },
      permission: "matter:read",
    },
  );
  if (isApiFailure(result)) return null;
  return result;
}

export async function fetchCitations(documentId: string): Promise<CitationSpanItem[]> {
  const result = await requestApi<CitationListResponse>(
    `/api/citation.list?documentId=${encodeURIComponent(documentId)}`,
    { permission: "matter:read" },
  );
  if (isApiFailure(result)) return [];
  return result.items;
}
