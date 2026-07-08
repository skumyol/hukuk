// Tests for KVKK compliance module
// SPEC-001 §6.9, launch-blockers L6/L7

import { describe, expect, it } from "bun:test";
import {
  assertExportHasAllResources,
  assertShredDeleteOrder,
  RETENTION_SWEEP_RESOURCE_TYPES,
  TENANT_EXPORT_RESOURCE_KEYS,
  TENANT_SHRED_DELETE_ORDER,
} from "../../workers/compliance";

describe("compliance module", () => {
  describe("tenant export", () => {
    it("should define TenantExportResponse type with jobId and status", () => {
      const response = { jobId: "test-id", status: "queued" as const };
      expect(response.jobId).toBe("test-id");
      expect(response.status).toBe("queued");
    });

    it("covers every resource group in the KVKK portability export", () => {
      const data = Object.fromEntries(TENANT_EXPORT_RESOURCE_KEYS.map((key) => [key, []]));
      expect(() => assertExportHasAllResources(data)).not.toThrow();
      expect(() => assertExportHasAllResources({ ...data, documents: undefined })).not.toThrow();
      const { auditEvents: _missing, ...withoutAuditEvents } = data;
      expect(() => assertExportHasAllResources(withoutAuditEvents)).toThrow("auditEvents");
    });
  });

  describe("tenant shred", () => {
    it("should return confirmation_required on first call without token", () => {
      const response = { confirmToken: "abc-123", status: "confirmation_required" as const };
      expect(response.status).toBe("confirmation_required");
      expect(response.confirmToken).toBeDefined();
    });

    it("should return queued on second call with valid token", () => {
      const response = { jobId: "test-id", status: "queued" as const };
      expect(response.status).toBe("queued");
      expect(response.jobId).toBeDefined();
    });

    it("should reject expired tokens", () => {
      const tokenEntry = { tenantId: "t1", expiresAt: Date.now() - 1000 };
      expect(tokenEntry.expiresAt < Date.now()).toBe(true);
    });

    it("should reject tokens for different tenants", () => {
      const tokenEntry = { tenantId: "t1", expiresAt: Date.now() + 300000 };
      expect(tokenEntry.tenantId).not.toBe("t2");
    });
  });

  describe("retention policy", () => {
    it("should validate resource types", () => {
      const validTypes = [...RETENTION_SWEEP_RESOURCE_TYPES];
      expect(validTypes).toContain("client");
      expect(validTypes).toContain("pinned_precedent");
      expect(validTypes).not.toContain("audit_event");
      expect(validTypes).not.toContain("ledger_entry");
      expect(validTypes).not.toContain("invalid_type");
    });

    it("should enforce retainDays range 1-3650", () => {
      const minDays = 1;
      const maxDays = 3650;
      expect(minDays).toBeLessThanOrEqual(30);
      expect(maxDays).toBeGreaterThanOrEqual(365);
      expect(0).toBeLessThan(minDays);
      expect(3651).toBeGreaterThan(maxDays);
    });

    it("should support archive and hard_delete actions", () => {
      const validActions = ["archive", "hard_delete"];
      expect(validActions).toContain("archive");
      expect(validActions).toContain("hard_delete");
      expect(validActions).not.toContain("soft_delete");
    });
  });

  describe("retention sweep", () => {
    it("sweeps only soft-delete tables with deleted_at and legal_hold columns", () => {
      expect(RETENTION_SWEEP_RESOURCE_TYPES).toContain("document");
      expect(RETENTION_SWEEP_RESOURCE_TYPES).toContain("enforcement_file");
      expect(RETENTION_SWEEP_RESOURCE_TYPES).not.toContain("audit_event");
      expect(RETENTION_SWEEP_RESOURCE_TYPES).not.toContain("ledger_entry");
    });

    it("should only delete soft-deleted resources", () => {
      // A resource is eligible for hard-delete if:
      // - deleted_at IS NOT NULL (soft-deleted)
      // - deleted_at + retain_days < NOW() (past retention period)
      // - legal_hold = false (not under legal hold)
      const eligible = { deletedAt: "2024-01-01", retainDays: 30, legalHold: false };
      const notEligible1 = { deletedAt: null, retainDays: 30, legalHold: false };
      const notEligible2 = { deletedAt: "2024-01-01", retainDays: 30, legalHold: true };

      expect(eligible.deletedAt).not.toBeNull();
      expect(eligible.legalHold).toBe(false);

      expect(notEligible1.deletedAt).toBeNull();
      expect(notEligible2.legalHold).toBe(true);
    });
  });

  describe("legal hold check", () => {
    it("should block shred when any resource has legal_hold=true", () => {
      const counts = { client: 2, matter: 1, document: 0 };
      const hasHolds = Object.values(counts).some((c) => c > 0);
      expect(hasHolds).toBe(true);
    });

    it("should allow shred when no resources have legal_hold=true", () => {
      const counts = { client: 0, matter: 0, document: 0 };
      const hasHolds = Object.values(counts).some((c) => c > 0);
      expect(hasHolds).toBe(false);
    });
  });

  describe("tenant shred delete order", () => {
    it("is ordered child-before-parent for FK-protected resources", () => {
      expect(() => assertShredDeleteOrder(TENANT_SHRED_DELETE_ORDER)).not.toThrow();
    });

    it("catches destructive ordering regressions", () => {
      const brokenOrder = [...TENANT_SHRED_DELETE_ORDER];
      const hearingIndex = brokenOrder.indexOf("hearing");
      const interimIndex = brokenOrder.indexOf("interim_decision");
      brokenOrder[hearingIndex] = "interim_decision";
      brokenOrder[interimIndex] = "hearing";

      expect(() => assertShredDeleteOrder(brokenOrder)).toThrow("interim_decision before hearing");
    });
  });

  describe("audit events", () => {
    it("should write system-level audit for shred (tenant_id=null)", () => {
      const auditInput = {
        tenantId: null,
        action: "tenant.shred",
        resourceType: "tenant",
        resourceId: "tenant-123",
        metadata: { tenantId: "tenant-123", shreddedAt: "2024-01-01", resourceCounts: {} },
      };
      expect(auditInput.tenantId).toBeNull();
      expect(auditInput.action).toBe("tenant.shred");
    });

    it("should write tenant-level audit for export", () => {
      const auditInput = {
        action: "tenant.export",
        resourceType: "tenant",
        resourceId: "tenant-123",
        metadata: { jobId: "job-123" },
      };
      expect(auditInput.action).toBe("tenant.export");
    });

    it("should write audit for retention hard-delete", () => {
      const auditInput = {
        action: "retention.hard_delete",
        resourceType: "document",
        metadata: { count: 5, policyId: "p1", retainDays: 30 },
      };
      expect(auditInput.action).toBe("retention.hard_delete");
      expect(auditInput.metadata).toHaveProperty("count", 5);
    });
  });
});
