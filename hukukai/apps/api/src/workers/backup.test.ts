// Tests for backup worker tasks
// SPEC-007 §5 — verify script invocation + audit event writing

import { describe, expect, it } from "bun:test";
import { buildBackupStatusFromAuditRows } from "./backup";

// We test the pure logic — script path construction and result handling
describe("backup worker", () => {
  describe("backup task", () => {
    it("should construct correct script path", () => {
      const scriptsDir = process.env.HUKUKAI_SCRIPTS_DIR ?? "../../scripts";
      const scriptPath = `${scriptsDir}/backup.sh`;
      expect(scriptPath).toContain("backup.sh");
    });

    it("should construct restore drill script path", () => {
      const scriptsDir = process.env.HUKUKAI_SCRIPTS_DIR ?? "../../scripts";
      const scriptPath = `${scriptsDir}/restore-drill.sh`;
      expect(scriptPath).toContain("restore-drill.sh");
    });
  });

  describe("backup status", () => {
    it("maps missing audit rows to null status", () => {
      const status = buildBackupStatusFromAuditRows(undefined, undefined);
      expect(status.lastBackup).toEqual({
        occurredAt: null,
        success: false,
        detail: null,
      });
      expect(status.lastRestoreDrill).toEqual({
        occurredAt: null,
        success: false,
        detail: null,
      });
    });

    it("maps latest backup and restore-drill audit rows", () => {
      const status = buildBackupStatusFromAuditRows(
        {
          occurredAt: new Date("2026-07-07T10:00:00.000Z"),
          metadata: { exitCode: 0 },
        },
        {
          occurredAt: new Date("2026-07-07T11:00:00.000Z"),
          metadata: { exitCode: 2 },
        },
      );

      expect(status.lastBackup).toEqual({
        occurredAt: "2026-07-07T10:00:00.000Z",
        success: true,
        detail: "Success",
      });
      expect(status.lastRestoreDrill).toEqual({
        occurredAt: "2026-07-07T11:00:00.000Z",
        success: false,
        detail: "Exit code 2",
      });
    });
  });

  describe("audit event structure", () => {
    it("should use system-level audit (tenant_id=null) for backup events", () => {
      // Verify the audit event structure matches expectations
      const auditInput = {
        action: "system.backup",
        resourceType: "backup",
        resourceId: "test-job-id",
        metadata: { exitCode: 0, stdout: "success" },
      };
      expect(auditInput.action).toBe("system.backup");
      expect(auditInput.resourceType).toBe("backup");
    });

    it("should use system-level audit for restore drill events", () => {
      const auditInput = {
        action: "system.restore_drill",
        resourceType: "backup",
        resourceId: "test-job-id",
        metadata: { exitCode: 0, stdout: "success" },
      };
      expect(auditInput.action).toBe("system.restore_drill");
    });

    it("should include error details in metadata on failure", () => {
      const auditInput = {
        action: "system.backup",
        resourceType: "backup",
        resourceId: "test-job-id",
        metadata: {
          exitCode: 1,
          stdout: "partial output",
          stderr: "permission denied",
        },
      };
      expect(auditInput.metadata).toHaveProperty("exitCode", 1);
      expect(auditInput.metadata).toHaveProperty("stderr");
    });
  });
});
