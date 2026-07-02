// SPEC-002 §7 — Error envelope
// Every API response uses this shape for errors.

export type ApiError = {
  ok: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  traceId?: string;
};

export type ApiSuccess<T> = {
  ok: true;
  data: T;
};

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export function success<T>(data: T): ApiSuccess<T> {
  return { ok: true, data };
}

export function error(code: string, message: string, details?: Record<string, unknown>): ApiError {
  return { ok: false, error: { code, message, details } };
}

// SPEC-002 §7.1 — Standard error codes
export const ErrorCodes = {
  UNAUTHENTICATED: "UNAUTHENTICATED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION_ERROR: "VALIDATION_ERROR",
  CONFLICT: "CONFLICT",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL: "INTERNAL",
  SERVICE_UNAVAILABLE: "SERVICE_UNAVAILABLE",
} as const;

export class ApiErrorException extends Error {
  constructor(
    public code: string,
    message: string,
    public details?: Record<string, unknown>,
    public httpStatus: number = 400,
  ) {
    super(message);
  }

  toResponse(): ApiError {
    return error(this.code, this.message, this.details);
  }
}

// SPEC-002 §4 — Zod-based validation helper
// biome-ignore lint/suspicious/noExplicitAny: Zod v4 generics differ across package boundaries
export function validateWithSchema(schema: any, data: unknown): unknown {
  const result = schema.safeParse(data);
  if (!result.success) {
    const fields = result.error.issues.map((i: { path: PropertyKey[] }) => i.path.join("."));
    throw new ApiErrorException(
      ErrorCodes.VALIDATION_ERROR,
      result.error.issues.map((i: { message: string }) => i.message).join("; "),
      { fields },
      422,
    );
  }
  return result.data;
}

export function handleError(err: unknown): { status: number; body: ApiError } {
  if (err instanceof ApiErrorException) {
    return { status: err.httpStatus, body: err.toResponse() };
  }

  if (err instanceof Error) {
    console.error("[api] unhandled error:", err);
    return {
      status: 500,
      body: error(ErrorCodes.INTERNAL, "An unexpected error occurred"),
    };
  }

  console.error("[api] unknown error:", err);
  return {
    status: 500,
    body: error(ErrorCodes.INTERNAL, "An unexpected error occurred"),
  };
}
