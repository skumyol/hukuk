// D20 / SPEC-007 §7 — Request tracing middleware
// Wraps each API request with an OTel span and attaches request_id + tenant_id to logs.

import { randomUUID } from "node:crypto";
import type { AuthedRequest } from "../identity/auth-middleware";
import { Logger, log, withSpanAsync } from "../observability";
import type { Span } from "@opentelemetry/api";

export type RequestMeta = {
  requestId: string;
  method: string;
  path: string;
  tenantId?: string;
  userId?: string;
};

export function createRequestMeta(req: AuthedRequest): RequestMeta {
  const requestId = req.headers.get("x-request-id") ?? randomUUID();
  const url = new URL(req.url);
  const meta: RequestMeta = {
    requestId,
    method: req.method,
    path: url.pathname,
  };

  if (req.auth) {
    meta.tenantId = req.auth.claims.tenant_id;
    meta.userId = req.auth.claims.sub;
  }

  return meta;
}

export function requestLogger(meta: RequestMeta): Logger {
  return new Logger({
    module: "api",
    requestId: meta.requestId,
    tenantId: meta.tenantId,
  });
}

export async function tracedRequest<T>(
  meta: RequestMeta,
  handler: (span: Span, logger: Logger) => Promise<T>,
): Promise<T> {
  return withSpanAsync(
    `api.${meta.method}.${meta.path}`,
    async (span) => {
      span.setAttributes({
        "http.method": meta.method,
        "http.route": meta.path,
        "request.id": meta.requestId,
      });
      if (meta.tenantId) {
        span.setAttribute("tenant.id", meta.tenantId);
      }
      if (meta.userId) {
        span.setAttribute("user.id", meta.userId);
      }

      const logger = requestLogger(meta);
      return handler(span, logger);
    },
    {
      "http.method": meta.method,
      "http.route": meta.path,
    },
  );
}

export { log };
