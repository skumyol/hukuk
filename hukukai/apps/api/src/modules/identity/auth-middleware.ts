import { type JwtClaims, verifySessionJwt } from "./jwt";

// SPEC-006 §4 — auth middleware: extract JWT, verify, attach claims to request context
// SPEC-002 §3 — every call (except health.*) requires valid JWT in Authorization: Bearer

export type AuthContext = {
  claims: JwtClaims;
};

export type AuthedRequest = Request & {
  auth?: AuthContext;
};

export class AuthError extends Error {
  constructor(
    public code: "UNAUTHENTICATED" | "FORBIDDEN",
    message: string,
  ) {
    super(message);
  }
}

// Paths that don't require an API JWT (SPEC-002 §7.1, SPEC-006).
// auth.login is protected by a valid Kratos session token; auth.refresh is
// protected by a stored refresh-token hash lookup.
const PUBLIC_PATHS = new Set([
  "/api/health.ping",
  "/api/health.check",
  "/.well-known/jwks.json",
  "/api/auth.login",
  "/api/auth.refresh",
]);

export async function authMiddleware(req: AuthedRequest): Promise<AuthContext | null> {
  const path = new URL(req.url).pathname;

  // Public paths skip auth
  if (PUBLIC_PATHS.has(path)) {
    return null;
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new AuthError("UNAUTHENTICATED", "Missing or invalid Authorization header");
  }

  const token = authHeader.slice(7);
  try {
    const claims = await verifySessionJwt(token);
    return { claims };
  } catch {
    throw new AuthError("UNAUTHENTICATED", "Invalid or expired token");
  }
}
