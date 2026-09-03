import type { SessionMeResponse } from "@hukukai/contracts";
import type { UserRole } from "@hukukai/domain";
import { eq, sql } from "drizzle-orm";
import { db, schema, withTenantContext } from "../../db";
import { writeAuditEvent } from "../audit/writer";
import { generateRefreshToken, type JwtClaims, signSessionJwt } from "./jwt";
import { getSession, type KratosAuthMethod, type KratosSession } from "./kratos-client";

const MFA_METHODS: ReadonlySet<string> = new Set(["totp", "webauthn", "lookup_secret"]);

function isMfaVerified(session: KratosSession): boolean {
  const methods = session.authentication_methods ?? [];
  const completedMfa = methods.filter(
    (m: KratosAuthMethod) => MFA_METHODS.has(m.method) && m.completed_at,
  );
  return completedMfa.length > 0;
}

// SPEC-006 §5 — Login flow: validate Kratos session → resolve app_user + roles → mint JWT

export type LoginResult = {
  accessToken: string;
  refreshToken: string;
  claims: JwtClaims;
};

type ResolvedAppUser = {
  id: string;
  tenantId: string;
  email: string;
  displayName: string;
  isActive: boolean;
  kratosId: string | null;
};

function hashToken(token: string): string {
  // SHA-256 hash of the refresh token — never store plaintext
  const hash = new Bun.CryptoHasher("sha256");
  hash.update(token);
  return hash.digest("hex");
}

// Provision a new tenant + app_user for a first-time Kratos identity.
// Uses a SECURITY DEFINER function to bypass RLS (auth-bootstrap exception).
async function provisionUser(
  kratosIdentityId: string,
  email: string,
  displayName: string,
): Promise<ResolvedAppUser> {
  // Create tenant + app_user + admin role assignment in a single transaction
  // using the superuser connection (MIGRATION_DATABASE_URL)
  const result = await db.execute<{
    id: string;
    tenant_id: string;
    email: string;
    display_name: string;
    is_active: boolean;
    kratos_id: string | null;
  }>(sql`select * from provision_new_user(${kratosIdentityId}, ${email}, ${displayName})`);

  const row = result[0];
  if (!row) {
    throw new Error("Provisioning failed");
  }

  return {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    displayName: row.display_name,
    isActive: row.is_active,
    kratosId: row.kratos_id,
  };
}

export async function exchangeKratosSessionForJwt(
  kratosSessionToken: string,
  provision?: boolean,
  displayName?: string,
): Promise<LoginResult> {
  // 1. Validate Kratos session
  const kratosSession: KratosSession = await getSession(kratosSessionToken);
  if (!kratosSession.active) {
    throw new Error("Kratos session is not active");
  }

  const kratosIdentityId = kratosSession.identity.id;
  const email = kratosSession.identity.traits.email;

  // 2. Resolve app_user via SECURITY DEFINER function (SPEC-006 §5)
  // This function bypasses RLS as the narrow, audited auth-bootstrap exception.
  // It is owned by the superuser role and only returns the minimum fields needed.
  const result = await db.execute<{
    id: string;
    tenant_id: string;
    email: string;
    display_name: string;
    is_active: boolean;
    kratos_id: string | null;
  }>(sql`select * from resolve_app_user_by_kratos(${kratosIdentityId}, ${email})`);

  let row = result[0];
  if (!row) {
    if (!provision) {
      throw new Error("No app_user found for Kratos identity — provisioning needed");
    }
    // Auto-provision: create tenant + app_user for this new Kratos identity.
    // Prefer the display name from the Kratos identity traits (source of truth)
    // over the browser-supplied value, which could be spoofed.
    const user = await provisionUser(
      kratosIdentityId,
      email,
      kratosSession.identity.traits.display_name ?? displayName ?? email,
    );
    // Re-resolve to get the row in the same shape
    const reResult = await db.execute<{
      id: string;
      tenant_id: string;
      email: string;
      display_name: string;
      is_active: boolean;
      kratos_id: string | null;
    }>(sql`select * from resolve_app_user_by_kratos(${kratosIdentityId}, ${email})`);
    row = reResult[0];
    if (!row) {
      throw new Error("Provisioning failed — could not resolve user after creation");
    }
  }

  const user: ResolvedAppUser = {
    id: row.id,
    tenantId: row.tenant_id,
    email: row.email,
    displayName: row.display_name,
    isActive: row.is_active,
    kratosId: row.kratos_id,
  };

  if (!user.isActive) {
    throw new Error("User account is deactivated");
  }

  // Link kratos_id if not yet set (first login after migration)
  if (!user.kratosId) {
    await withTenantContext(user.tenantId, async (tx) => {
      await tx
        .update(schema.appUser)
        .set({ kratosId: kratosIdentityId, lastLoginAt: new Date() })
        .where(eq(schema.appUser.id, user.id));
    });
  }

  // 3. Resolve roles from role_assignment (tenant-scoped via RLS)
  const roles = await withTenantContext(user.tenantId, async (tx) => {
    const assignments = await tx
      .select()
      .from(schema.roleAssignment)
      .where(eq(schema.roleAssignment.userId, user.id));

    return assignments.map((a) => a.role);
  });

  // 4. Mint session JWT
  const sessionId = kratosSession.id;
  const mfaVerified = isMfaVerified(kratosSession);
  const accessToken = await signSessionJwt({
    userId: user.id,
    tenantId: user.tenantId,
    roles,
    sessionId,
    mfaVerified,
  });

  // 5. Generate + store refresh token (SPEC-006 §4: revocable, httpOnly cookie)
  const refreshToken = generateRefreshToken();
  const tokenHash = hashToken(refreshToken);
  const refreshTtlSeconds = 7 * 24 * 60 * 60; // 7 days

  await withTenantContext(user.tenantId, async (tx) => {
    await tx.insert(schema.refreshToken).values({
      tenantId: user.tenantId,
      userId: user.id,
      tokenHash,
      sessionId,
      expiresAt: new Date(Date.now() + refreshTtlSeconds * 1000),
    });

    // 6. Audit the login event (SPEC-006 §8.6)
    await writeAuditEvent(tx, {
      actorUserId: user.id,
      action: "auth.login",
      resourceType: "app_user",
      resourceId: user.id,
      metadata: { sessionId },
    });
  });

  return {
    accessToken,
    refreshToken,
    claims: {
      sub: user.id,
      tenant_id: user.tenantId,
      roles,
      sid: sessionId,
      mfa_verified: mfaVerified,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 15 * 60,
    },
  };
}

// SPEC-006 §4 — Refresh access token using stored refresh token
// Validates the token hash via SECURITY DEFINER function, checks expiry + revocation, rotates JWT.
export async function refreshAccessToken(refreshToken: string): Promise<{
  accessToken: string;
  refreshToken: string;
  claims: JwtClaims;
}> {
  const tokenHash = hashToken(refreshToken);

  // Resolve token via SECURITY DEFINER function (bypasses RLS — auth refresh bootstrap)
  const tokenRows = await db.execute<{
    tenant_id: string;
    user_id: string;
    session_id: string;
    expires_at: Date;
    revoked_at: Date | null;
  }>(sql`select * from resolve_refresh_token(${tokenHash})`);

  const tokenRow = tokenRows[0];
  if (!tokenRow) {
    throw new Error("Invalid refresh token");
  }

  if (tokenRow.revoked_at) {
    throw new Error("Refresh token has been revoked");
  }

  if (new Date(tokenRow.expires_at) < new Date()) {
    throw new Error("Refresh token has expired");
  }

  const newRefreshToken = generateRefreshToken();
  const newTokenHash = hashToken(newRefreshToken);
  const refreshTtlSeconds = 7 * 24 * 60 * 60; // 7 days

  const roles = await withTenantContext(tokenRow.tenant_id, async (tx) => {
    await tx
      .update(schema.refreshToken)
      .set({ revokedAt: new Date() })
      .where(eq(schema.refreshToken.tokenHash, tokenHash));

    await tx.insert(schema.refreshToken).values({
      tenantId: tokenRow.tenant_id,
      userId: tokenRow.user_id,
      tokenHash: newTokenHash,
      sessionId: tokenRow.session_id,
      expiresAt: new Date(Date.now() + refreshTtlSeconds * 1000),
    });

    const assignments = await tx
      .select()
      .from(schema.roleAssignment)
      .where(eq(schema.roleAssignment.userId, tokenRow.user_id));

    const nextRoles = assignments.map((a) => a.role);

    await writeAuditEvent(tx, {
      actorUserId: tokenRow.user_id,
      action: "auth.refresh",
      resourceType: "app_user",
      resourceId: tokenRow.user_id,
      metadata: { sessionId: tokenRow.session_id },
    });

    return nextRoles;
  });

  const accessToken = await signSessionJwt({
    userId: tokenRow.user_id,
    tenantId: tokenRow.tenant_id,
    roles,
    sessionId: tokenRow.session_id,
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    claims: {
      sub: tokenRow.user_id,
      tenant_id: tokenRow.tenant_id,
      roles,
      sid: tokenRow.session_id,
      mfa_verified: false,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 15 * 60,
    },
  };
}

export async function logout(
  userId: string,
  tenantId: string,
  sessionId: string,
  refreshToken?: string,
): Promise<void> {
  await withTenantContext(tenantId, async (tx) => {
    // Revoke refresh token if provided
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      await tx
        .update(schema.refreshToken)
        .set({ revokedAt: new Date() })
        .where(eq(schema.refreshToken.tokenHash, tokenHash));
    }

    // Audit the logout
    await writeAuditEvent(tx, {
      actorUserId: userId,
      action: "auth.logout",
      resourceType: "app_user",
      resourceId: userId,
      metadata: { sessionId },
    });
  });

  // Revoke Kratos session (best-effort — Kratos may already have expired it)
  // This would call revokeSession if we had the kratos identity id
}

// SPEC-002 §7.1 — session.me: return current user, tenant, and roles from JWT claims
export async function getSessionMe(claims: JwtClaims): Promise<SessionMeResponse> {
  return withTenantContext(claims.tenant_id, async (tx) => {
    const [userRow] = await tx
      .select({
        id: schema.appUser.id,
        displayName: schema.appUser.displayName,
        email: schema.appUser.email,
      })
      .from(schema.appUser)
      .where(eq(schema.appUser.id, claims.sub))
      .limit(1);

    const [tenantRow] = await tx
      .select({
        id: schema.tenant.id,
        name: schema.tenant.name,
        packageCode: schema.tenant.packageCode,
      })
      .from(schema.tenant)
      .where(eq(schema.tenant.id, claims.tenant_id))
      .limit(1);

    const assignments = await tx
      .select()
      .from(schema.roleAssignment)
      .where(eq(schema.roleAssignment.userId, claims.sub));

    return {
      user: {
        id: userRow?.id ?? claims.sub,
        displayName: userRow?.displayName ?? "",
        email: userRow?.email ?? "",
      },
      tenant: {
        id: tenantRow?.id ?? claims.tenant_id,
        name: tenantRow?.name ?? "",
        packageCode: tenantRow?.packageCode ?? "starter",
      },
      roles: (assignments.map((a) => a.role) as UserRole[]) ?? claims.roles,
    };
  });
}
