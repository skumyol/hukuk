import type { ApiResponse } from "@hukukai/contracts";

// Use relative URL so nginx proxies to the API container.
// The API paths all start with /api/ which nginx proxies to port 4000.
const API_BASE_URL = "";

export type ApiFailure =
  | { kind: "permission_denied"; permission: string }
  | { kind: "api_unavailable" };

export async function requestApi<T>(
  path: string,
  options: { method?: string; body?: Record<string, unknown>; permission: string },
): Promise<T | ApiFailure> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method: options.method ?? "GET",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
      },
      body: options.body ? JSON.stringify(options.body) : undefined,
      credentials: "include",
    });

    if (response.status === 401 || response.status === 403) {
      return { kind: "permission_denied", permission: options.permission };
    }

    const body = (await response.json()) as ApiResponse<T>;

    if (body.ok) {
      return body.data;
    }

    if (body.error.code === "UNAUTHENTICATED") {
      return { kind: "permission_denied", permission: "authenticated session" };
    }

    if (body.error.code === "FORBIDDEN") {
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
