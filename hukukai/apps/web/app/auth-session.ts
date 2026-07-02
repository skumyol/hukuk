import type { ApiResponse, LoginResponse, LogoutResponse } from "@hukukai/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const ACCESS_TOKEN_COOKIE = "hukukai_access_token";
export const REFRESH_TOKEN_COOKIE = "hukukai_refresh_token";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

function loginErrorUrl(message: string): string {
  return `/login?error=${encodeURIComponent(message)}`;
}

export async function getAccessToken(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value ?? process.env.HUKUKAI_DEV_ACCESS_TOKEN;
}

export async function hasWebSession(): Promise<boolean> {
  return Boolean(await getAccessToken());
}

export async function loginWithKratosSession(formData: FormData): Promise<void> {
  "use server";

  const kratosSessionToken = String(formData.get("kratosSessionToken") ?? "").trim();
  const nextPath = String(formData.get("next") ?? "/");
  const safeNextPath = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  if (!kratosSessionToken) {
    redirect(loginErrorUrl("Kratos session token gerekli"));
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth.login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kratosSessionToken }),
      cache: "no-store",
    });
  } catch {
    redirect(loginErrorUrl("API bağlantısı kurulamadı"));
  }

  const body = (await response.json().catch(() => null)) as ApiResponse<LoginResponse> | null;
  if (!body?.ok) {
    redirect(loginErrorUrl(body?.error.message ?? "Giriş başarısız"));
  }

  const cookieStore = await cookies();
  cookieStore.set(ACCESS_TOKEN_COOKIE, body.data.accessToken, {
    ...cookieOptions,
    maxAge: 15 * 60,
  });
  cookieStore.set(REFRESH_TOKEN_COOKIE, body.data.refreshToken, {
    ...cookieOptions,
    maxAge: 7 * 24 * 60 * 60,
  });

  redirect(safeNextPath);
}

export async function logoutWebSession(): Promise<void> {
  "use server";

  const cookieStore = await cookies();
  const accessToken = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (accessToken) {
    await fetch(`${API_BASE_URL}/api/auth.logout`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    })
      .then(async (response) => {
        const _body = (await response
          .json()
          .catch(() => null)) as ApiResponse<LogoutResponse> | null;
        return _body;
      })
      .catch(() => null);
  }

  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
  redirect("/login");
}
