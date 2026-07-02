import type { ApiResponse, DashboardResponse } from "@hukukai/contracts";
import { getAccessToken } from "./auth-session";
import type { AsyncScreen } from "./frontend-contracts";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";

export async function getDashboardSummaryScreen(): Promise<AsyncScreen<DashboardResponse>> {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    return { state: "permission_denied", requiredPermission: "authenticated session" };
  }

  try {
    const response = await fetch(`${API_BASE_URL}/api/dashboard.summary`, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      cache: "no-store",
    });

    const body = (await response.json()) as ApiResponse<DashboardResponse>;

    if (body.ok) {
      return body.data.recentMatters.length === 0 &&
        body.data.workQueue.length === 0 &&
        body.data.jobs.length === 0
        ? { state: "empty", title: "Henüz canlı dava verisi yok", actionLabel: "Yeni dava" }
        : { state: "ready", data: body.data };
    }

    if (response.status === 401 || body.error.code === "UNAUTHENTICATED") {
      return { state: "permission_denied", requiredPermission: "authenticated session" };
    }

    if (response.status === 403 || body.error.code === "FORBIDDEN") {
      return { state: "permission_denied", requiredPermission: "matter:read" };
    }

    return { state: "api_unavailable", retryLabel: "Tekrar dene" };
  } catch {
    return { state: "api_unavailable", retryLabel: "Tekrar dene" };
  }
}
