"use server";

import type { ApiResponse, LoginResponse, LogoutResponse } from "@hukukai/contracts";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "./auth-session";

const API_BASE_URL = process.env.HUKUKAI_API_URL ?? "http://localhost:4000";
const KRATOS_PUBLIC_URL = process.env.KRATOS_PUBLIC_URL ?? "http://localhost:4433";
const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};

function loginErrorUrl(message: string): string {
  return `/login?error=${encodeURIComponent(message)}`;
}

function registerErrorUrl(message: string): string {
  return `/kayit?error=${encodeURIComponent(message)}`;
}

// --- Kratos self-service login flow (email + password) ---

type KratosLoginFlow = {
  id: string;
  ui: {
    action: string;
    method: string;
    nodes: Array<{
      type: string;
      group: string;
      attributes: Record<string, unknown>;
      messages: unknown[];
    }>;
  };
};

type KratosLoginResponse = {
  session_token: string;
  session: {
    id: string;
    identity: { id: string; traits: { email: string; display_name: string } };
  };
};

async function initKratosLoginFlow(): Promise<KratosLoginFlow> {
  const res = await fetch(`${KRATOS_PUBLIC_URL}/self-service/login/api`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Kratos login flow init failed: ${res.status}`);
  }
  return res.json();
}

async function submitKratosLogin(
  flowId: string,
  email: string,
  password: string,
): Promise<KratosLoginResponse> {
  const res = await fetch(
    `${KRATOS_PUBLIC_URL}/self-service/login?flow=${flowId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        method: "password",
        identifier: email,
        password,
        csrf_token: "", // API flows don't need CSRF
      }),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.ui?.messages?.[0]?.text ?? body?.error?.message ?? "Giriş başarısız";
    throw new Error(msg);
  }
  return res.json();
}

// --- Kratos self-service registration flow ---

type KratosRegistrationFlow = {
  id: string;
  ui: {
    action: string;
    method: string;
  };
};

type KratosRegistrationResponse = {
  session_token?: string;
  session?: {
    id: string;
    identity: { id: string; traits: { email: string; display_name: string } };
  };
  continue_with?: string[];
};

async function initKratosRegistrationFlow(): Promise<KratosRegistrationFlow> {
  const res = await fetch(`${KRATOS_PUBLIC_URL}/self-service/registration/api`, {
    method: "GET",
    headers: { Accept: "application/json" },
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(`Kratos registration flow init failed: ${res.status}`);
  }
  return res.json();
}

async function submitKratosRegistration(
  flowId: string,
  email: string,
  password: string,
  displayName: string,
): Promise<KratosRegistrationResponse> {
  const res = await fetch(
    `${KRATOS_PUBLIC_URL}/self-service/registration?flow=${flowId}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        method: "password",
        traits: {
          email,
          display_name: displayName,
        },
        password,
        csrf_token: "",
      }),
      cache: "no-store",
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    const msg = body?.ui?.messages?.[0]?.text ?? body?.error?.message ?? "Kayıt başarısız";
    throw new Error(msg);
  }
  return res.json();
}

// --- Server actions ---

export async function loginWithEmailPassword(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextPath = String(formData.get("next") ?? "/");
  const safeNextPath = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";

  if (!email || !password) {
    redirect(loginErrorUrl("E-posta ve şifre gerekli"));
  }

  let kratosSessionToken: string;
  try {
    const flow = await initKratosLoginFlow();
    const result = await submitKratosLogin(flow.id, email, password);
    kratosSessionToken = result.session_token;
  } catch (err) {
    redirect(loginErrorUrl(err instanceof Error ? err.message : "Giriş başarısız"));
  }

  // Exchange Kratos session for JWT via API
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
    const msg = body?.error.message ?? "Giriş başarısız";
    // If user doesn't exist in app DB, try provisioning
    if (msg.includes("provisioning needed")) {
      redirect(`/kayit?email=${encodeURIComponent(email)}&auto=1`);
    }
    redirect(loginErrorUrl(msg));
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

export async function registerWithEmailPassword(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const displayName = String(formData.get("displayName") ?? "").trim();

  if (!email || !password || !displayName) {
    redirect(registerErrorUrl("Tüm alanlar gerekli"));
  }

  if (password.length < 8) {
    redirect(registerErrorUrl("Şifre en az 8 karakter olmalı"));
  }

  // 1. Register in Kratos
  let kratosSessionToken: string;
  try {
    const flow = await initKratosRegistrationFlow();
    const result = await submitKratosRegistration(flow.id, email, password, displayName);
    if (!result.session_token) {
      throw new Error("Kayıt tamamlandı ancak oturum açılamadı");
    }
    kratosSessionToken = result.session_token;
  } catch (err) {
    redirect(registerErrorUrl(err instanceof Error ? err.message : "Kayıt başarısız"));
  }

  // 2. Provision tenant + app_user via API, then exchange for JWT
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/auth.login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kratosSessionToken, provision: true, displayName }),
      cache: "no-store",
    });
  } catch {
    redirect(registerErrorUrl("API bağlantısı kurulamadı"));
  }

  const body = (await response.json().catch(() => null)) as ApiResponse<LoginResponse> | null;
  if (!body?.ok) {
    redirect(registerErrorUrl(body?.error.message ?? "Kayıt başarısız"));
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

  redirect("/");
}

// Legacy: login with raw Kratos session token (kept for dev/debug)
export async function loginWithKratosSession(formData: FormData): Promise<void> {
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
