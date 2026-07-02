import type { ApiResponse } from "@hukukai/contracts";
import { getAccessToken } from "./auth-session";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";

export type ApiFailure =
  | { kind: "permission_denied"; permission: string }
  | { kind: "api_unavailable" };

export async function requestApi<T>(
  path: string,
  options: { method?: string; body?: Record<string, unknown>; permission: string },
): Promise<T | ApiFailure> {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    return { kind: "permission_denied", permission: "authenticated session" };
  }

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });

    const body = (await response.json()) as ApiResponse<T>;

    if (body.ok) {
      return body.data;
    }

    if (response.status === 401 || body.error.code === "UNAUTHENTICATED") {
      return { kind: "permission_denied", permission: "authenticated session" };
    }

    if (response.status === 403 || body.error.code === "FORBIDDEN") {
      return { kind: "permission_denied", permission: options.permission };
    }

    return { kind: "api_unavailable" };
  } catch {
    return { kind: "api_unavailable" };
  }
}

export function isApiFailure<T>(result: T | ApiFailure): result is ApiFailure {
  return typeof result === "object" && result !== null && "kind" in result;
}

export function formString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}
