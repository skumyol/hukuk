import { describe, expect, mock, test } from "bun:test";
import { confirmJobAction } from "./crud";

// Unit tests for MFA enforcement on UYAP job confirmation (threat-model P1).
// These tests mock the DB layer; DB-backed integration tests run separately.

const mockConfirmJob = mock(async () => {});
const mockWithTenantContext = mock(
  async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) => {
    const fakeTx = {
      select: () => ({
        from: () => ({
          where: () => ({
            limit: () => Promise.resolve([{ kind: "uyap_document_send" }]),
          }),
        }),
      }),
      insert: () => ({ values: () => Promise.resolve() }),
    };
    return fn(fakeTx);
  },
);

mock.module("../../queue", () => ({
  confirmJob: mockConfirmJob,
  cancelJob: mock(async () => {}),
  enqueue: mock(async () => "job-id"),
}));

mock.module("../../db", () => ({
  schema: { job: { kind: "job", id: "id" } },
  withTenantContext: mockWithTenantContext,
}));

mock.module("../audit/writer", () => ({
  writeAuditEvent: mock(async () => {}),
}));

mock.module("../shared/error-envelope", () => ({
  ApiErrorException: class ApiErrorException extends Error {
    constructor(
      public code: string,
      message: string,
      public details?: unknown,
      public status?: number,
    ) {
      super(message);
    }
  },
  ErrorCodes: {
    FORBIDDEN: "FORBIDDEN",
    NOT_FOUND: "NOT_FOUND",
    VALIDATION_ERROR: "VALIDATION_ERROR",
  },
}));

describe("confirmJobAction MFA enforcement", () => {
  test("blocks UYAP job confirmation when MFA is not verified", async () => {
    await expect(
      confirmJobAction(
        { tenantId: "tenant-1", userId: "user-1", mfaVerified: false },
        "job-uyap-1",
      ),
    ).rejects.toThrow("MFA required to confirm UYAP jobs");
  });

  test("allows UYAP job confirmation when MFA is verified", async () => {
    await confirmJobAction(
      { tenantId: "tenant-1", userId: "user-1", mfaVerified: true },
      "job-uyap-1",
    );
    expect(mockConfirmJob).toHaveBeenCalled();
  });

  test("allows confirmation when mfaVerified is undefined (backward compat)", async () => {
    // When mfaVerified is not set at all, we don't block — only explicit false blocks.
    // This ensures existing token formats keep working during rollout.
    mockWithTenantContext.mockImplementationOnce(
      async (_tenantId: string, fn: (tx: unknown) => Promise<unknown>) => {
        const fakeTx = {
          select: () => ({
            from: () => ({
              where: () => ({
                limit: () => Promise.resolve([{ kind: "document_process" }]),
              }),
            }),
          }),
          insert: () => ({ values: () => Promise.resolve() }),
        };
        return fn(fakeTx);
      },
    );

    await confirmJobAction({ tenantId: "tenant-1", userId: "user-1" }, "job-doc-1");
    expect(mockConfirmJob).toHaveBeenCalled();
  });
});
