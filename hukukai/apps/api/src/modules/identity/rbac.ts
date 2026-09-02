import { AuthError } from "./auth-middleware";
import type { JwtClaims } from "./jwt";

// SPEC-002 §5 — RBAC permission mapping
// Roles: admin, avukat, katip, stajyer, muhasebe
// Enforcement is two-layered: middleware checks permission AND RLS scopes data to tenant

export type PermissionScope =
  | "client:read"
  | "client:write"
  | "client:delete"
  | "matter:read"
  | "matter:write"
  | "matter:delete"
  | "deadline:confirm"
  | "task:read"
  | "task:write"
  | "note:read"
  | "note:write"
  | "uyap_job:confirm"
  | "helper:read"
  | "helper:write"
  | "finance:read"
  | "finance:write"
  | "notification:read"
  | "notification:write"
  | "document:read"
  | "document:write"
  | "document:export"
  | "kararlar:read"
  | "kararlar:write"
  | "ai:read"
  | "ai:write"
  | "templates:read"
  | "templates:write"
  | "user:manage"
  | "admin:*";

const ROLE_PERMISSIONS: Record<string, PermissionScope[]> = {
  admin: [
    "admin:*",
    "client:read",
    "client:write",
    "client:delete",
    "matter:read",
    "matter:write",
    "matter:delete",
    "deadline:confirm",
    "task:read",
    "task:write",
    "note:read",
    "note:write",
    "uyap_job:confirm",
    "helper:read",
    "helper:write",
    "finance:read",
    "finance:write",
    "notification:read",
    "notification:write",
    "document:read",
    "document:write",
    "document:export",
    "kararlar:read",
    "kararlar:write",
    "ai:read",
    "ai:write",
    "templates:read",
    "templates:write",
    "user:manage",
  ],
  avukat: [
    "client:read",
    "client:write",
    "matter:read",
    "matter:write",
    "deadline:confirm",
    "task:read",
    "task:write",
    "note:read",
    "note:write",
    "uyap_job:confirm",
    "helper:read",
    "helper:write",
    "finance:read",
    "notification:read",
    "notification:write",
    "document:read",
    "document:write",
    "document:export",
    "kararlar:read",
    "kararlar:write",
    "ai:read",
    "ai:write",
    "templates:read",
    "templates:write",
  ],
  katip: [
    "client:read",
    "client:write",
    "matter:read",
    "matter:write",
    "task:read",
    "task:write",
    "note:read",
    "note:write",
    "helper:read",
    "notification:read",
    "document:read",
    "document:write",
    "kararlar:read",
    "ai:read",
    "templates:read",
  ],
  stajyer: [
    "client:read",
    "matter:read",
    "task:read",
    "task:write",
    "note:read",
    "note:write",
    "helper:read",
    "notification:read",
    "document:read",
    "kararlar:read",
    "templates:read",
  ],
  muhasebe: [
    "matter:read",
    "finance:read",
    "finance:write",
    "notification:read",
    "document:read",
    "kararlar:read",
    "ai:read",
    "templates:read",
  ],
};

export function hasPermission(claims: JwtClaims, scope: PermissionScope): boolean {
  // admin:* grants everything
  if (claims.roles.includes("admin")) return true;

  for (const role of claims.roles) {
    const perms = ROLE_PERMISSIONS[role];
    if (perms?.includes(scope)) return true;
    if (perms?.includes("admin:*")) return true;
  }

  return false;
}

export function requirePermission(claims: JwtClaims, scope: PermissionScope): void {
  if (!hasPermission(claims, scope)) {
    throw new AuthError("FORBIDDEN", `Missing required permission: ${scope}`);
  }
}

export function requireRole(claims: JwtClaims, ...roles: string[]): void {
  if (!roles.some((r) => claims.roles.includes(r))) {
    throw new AuthError("FORBIDDEN", `Missing required role: ${roles.join(" or ")}`);
  }
}
