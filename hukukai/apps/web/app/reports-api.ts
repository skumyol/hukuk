import type {
  ApiResponse,
  ClientPortfolioReportResponse,
  DeadlineRiskReportResponse,
  ReportsOverviewResponse,
  StaffWorkloadReportResponse,
} from "@hukukai/contracts";
import { getAccessToken } from "./auth-session";
import type { AsyncScreen } from "./frontend-contracts";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";

export type ReportsScreen = {
  overview: AsyncScreen<ReportsOverviewResponse>;
  deadlineRisk: AsyncScreen<DeadlineRiskReportResponse>;
  staffWorkload: AsyncScreen<StaffWorkloadReportResponse>;
  clientPortfolio: AsyncScreen<ClientPortfolioReportResponse>;
};

async function fetchReport<T>(
  path: string,
): Promise<AsyncScreen<T>> {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    return { state: "permission_denied", requiredPermission: "authenticated session" };
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    });

    const body = (await response.json()) as ApiResponse<T>;

    if (body.ok) {
      return { state: "ready", data: body.data };
    }

    if (response.status === 401 || body.error.code === "UNAUTHENTICATED") {
      return { state: "permission_denied", requiredPermission: "authenticated session" };
    }

    if (response.status === 403 || body.error.code === "FORBIDDEN") {
      return { state: "permission_denied", requiredPermission: "reports access" };
    }

    return { state: "api_unavailable", retryLabel: "Tekrar dene" };
  } catch {
    return { state: "api_unavailable", retryLabel: "Tekrar dene" };
  }
}

export async function getReportsScreen(): Promise<ReportsScreen> {
  const [overview, deadlineRisk, staffWorkload, clientPortfolio] = await Promise.all([
    fetchReport<ReportsOverviewResponse>("/api/reports.overview"),
    fetchReport<DeadlineRiskReportResponse>("/api/reports.deadline_risk"),
    fetchReport<StaffWorkloadReportResponse>("/api/reports.staff_workload"),
    fetchReport<ClientPortfolioReportResponse>("/api/reports.client_portfolio"),
  ]);

  return { overview, deadlineRisk, staffWorkload, clientPortfolio };
}
