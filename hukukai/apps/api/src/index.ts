import { mockDashboard } from "@hukukai/contracts";
import { apiModuleRegistry } from "./modules";
import { exchangeKratosSessionForJwt, logout, refreshAccessToken } from "./modules/identity/auth";
import { AuthError, type AuthedRequest, authMiddleware } from "./modules/identity/auth-middleware";
import { getJwks } from "./modules/identity/jwt";
import { hasPermission, type PermissionScope } from "./modules/identity/rbac";
import { ErrorCodes, error, handleError, success } from "./modules/shared/error-envelope";
import { workerRegistry } from "./workers";

const port = Number(process.env.PORT ?? 4000);

type RouteHandler = (req: AuthedRequest) => Promise<Response> | Response;

type RouteDef = {
  method: string;
  pattern: RegExp;
  handler: RouteHandler;
  permission?: PermissionScope;
};

// SPEC-002 §3 — RPC-style API surface
const routes: RouteDef[] = [
  // Health (public, no auth)
  {
    method: "GET",
    pattern: /^\/api\/health\.ping$/,
    handler: () => Response.json(success({ status: "ok" })),
  },
  {
    method: "GET",
    pattern: /^\/api\/health\.check$/,
    handler: () =>
      Response.json(
        success({
          status: "ok",
          service: "hukukai-api",
          architecture: "web-first-practice-erp",
          modules: apiModuleRegistry.map((m) => ({
            name: m.name,
            specs: m.specs,
            status: m.status,
          })),
          workers: workerRegistry.map((w) => ({
            name: w.name,
            specs: w.specs,
            status: w.status,
          })),
        }),
      ),
  },
  // JWKS endpoint (public)
  {
    method: "GET",
    pattern: /^\/\.well-known\/jwks\.json$/,
    handler: async () => Response.json(await getJwks()),
  },
  // Auth: exchange Kratos session token for JWT
  {
    method: "POST",
    pattern: /^\/api\/auth\.login$/,
    handler: async (req) => {
      const body = await req.json();
      if (!body.kratosSessionToken) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "kratosSessionToken required"), {
          status: 400,
        });
      }
      const result = await exchangeKratosSessionForJwt(body.kratosSessionToken);
      return Response.json(success(result));
    },
  },
  // Auth: refresh access token (SPEC-006 §4 — uses refresh token, not client-supplied identity)
  {
    method: "POST",
    pattern: /^\/api\/auth\.refresh$/,
    handler: async (req) => {
      const body = await req.json();
      if (!body.refreshToken) {
        return Response.json(error(ErrorCodes.VALIDATION_ERROR, "refreshToken required"), {
          status: 400,
        });
      }
      const result = await refreshAccessToken(body.refreshToken);
      return Response.json(success(result));
    },
  },
  // Auth: logout revokes the current refresh token and writes audit_event (authenticated)
  {
    method: "POST",
    pattern: /^\/api\/auth\.logout$/,
    handler: async (req) => {
      if (!req.auth) {
        return Response.json(error(ErrorCodes.UNAUTHENTICATED, "Authentication required"), {
          status: 401,
        });
      }
      const body = await req.json().catch(() => ({}));
      await logout(
        req.auth.claims.sub,
        req.auth.claims.tenant_id,
        req.auth.claims.sid,
        body.refreshToken,
      );
      return Response.json(success({ revoked: true }));
    },
  },
  // Dashboard (auth required)
  {
    method: "GET",
    pattern: /^\/api\/dashboard\.summary$/,
    handler: () => Response.json(success(mockDashboard)),
  },
];

async function handleRequest(req: AuthedRequest): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname;
  const method = req.method;

  // Find matching route
  const route = routes.find((r) => r.method === method && r.pattern.test(path));

  if (!route) {
    return Response.json(error(ErrorCodes.NOT_FOUND, `No route for ${method} ${path}`), {
      status: 404,
    });
  }

  // Auth check
  try {
    const authCtx = await authMiddleware(req);
    if (authCtx) {
      req.auth = authCtx;

      // Permission check
      if (route.permission && !hasPermission(authCtx.claims, route.permission)) {
        return Response.json(
          error(ErrorCodes.FORBIDDEN, `Missing permission: ${route.permission}`),
          { status: 403 },
        );
      }
    }
  } catch (err) {
    if (err instanceof AuthError) {
      const status = err.code === "UNAUTHENTICATED" ? 401 : 403;
      return Response.json(error(err.code, err.message), { status });
    }
    throw err;
  }

  // Execute handler
  try {
    return await route.handler(req);
  } catch (err) {
    const { status, body } = handleError(err);
    return Response.json(body, { status });
  }
}

Bun.serve({
  port,
  fetch(req: AuthedRequest) {
    return handleRequest(req);
  },
});

console.log(`HukukAI API listening on http://localhost:${port}`);
