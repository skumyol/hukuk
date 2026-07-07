// Kratos HTTP client — wraps Kratos Admin API (SPEC-006 §3)
// Kratos owns credentials/MFA/recovery; we resolve tenant membership + roles from our DB.

const KRATOS_ADMIN_URL = process.env.KRATOS_ADMIN_URL ?? "http://localhost:4434";
const KRATOS_PUBLIC_URL = process.env.KRATOS_PUBLIC_URL ?? "http://localhost:4433";

export type KratosIdentity = {
  id: string;
  traits: {
    email: string;
    display_name: string;
  };
  state: "active" | "inactive";
  metadata_public?: Record<string, unknown>;
};

export type KratosAuthMethod = {
  method: "password" | "totp" | "webauthn" | "oidc" | "lookup_secret";
  completed_at: string;
};

export type KratosSession = {
  id: string;
  identity: KratosIdentity;
  active: boolean;
  expires_at: string;
  authenticated_at: string;
  authentication_methods?: KratosAuthMethod[];
};

async function kratosFetch(path: string, init?: RequestInit, admin = true) {
  const base = admin ? KRATOS_ADMIN_URL : KRATOS_PUBLIC_URL;
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...init?.headers,
    },
  });

  if (!res.ok) {
    const body = await res.text();
    throw new KratosError(res.status, body);
  }

  if (res.status === 204) return null;
  return res.json();
}

export class KratosError extends Error {
  constructor(
    public status: number,
    public body: string,
  ) {
    super(`Kratos API error ${status}: ${body}`);
  }
}

export async function getIdentity(identityId: string): Promise<KratosIdentity> {
  return kratosFetch(`/admin/identities/${identityId}`);
}

export async function getSession(sessionToken: string): Promise<KratosSession> {
  // Use public API to check session validity
  const res = await fetch(`${KRATOS_PUBLIC_URL}/sessions/whoami`, {
    headers: {
      "X-Session-Token": sessionToken,
    },
  });

  if (!res.ok) {
    throw new KratosError(res.status, await res.text());
  }

  return res.json();
}

export async function listIdentities(): Promise<KratosIdentity[]> {
  return kratosFetch("/admin/identities");
}

export async function createIdentity(
  traits: { email: string; display_name: string },
  password?: string,
): Promise<KratosIdentity> {
  return kratosFetch("/admin/identities", {
    method: "POST",
    body: JSON.stringify({
      schema_id: "user",
      traits,
      credentials: password
        ? {
            password: {
              config: { password },
            },
          }
        : undefined,
    }),
  });
}

export async function deleteIdentity(identityId: string): Promise<void> {
  await kratosFetch(`/admin/identities/${identityId}`, { method: "DELETE" });
}

export async function adminGetSession(sessionId: string): Promise<KratosSession> {
  return kratosFetch(`/admin/sessions/${sessionId}`);
}

export async function revokeSession(identityId: string, sessionId: string): Promise<void> {
  await kratosFetch(`/admin/identities/${identityId}/sessions/${sessionId}`, { method: "DELETE" });
}
