import { describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { mockDashboard, specCodeMap } from "./index";

const workspaceRoot = existsSync(join(process.cwd(), "apps"))
  ? process.cwd()
  : join(process.cwd(), "hukukai");
const repoRoot = join(workspaceRoot, "..");

describe("mockDashboard contract seed", () => {
  test("contains the initial ERP metrics and work queue", () => {
    expect(mockDashboard.metrics.length).toBeGreaterThan(0);
    expect(mockDashboard.workQueue.some((item) => item.risk === "high")).toBe(true);
  });
});

describe("spec-to-code map", () => {
  test("covers every active spec once", () => {
    expect(specCodeMap).toHaveLength(18);
    expect(new Set(specCodeMap.map((entry) => entry.spec)).size).toBe(18);
  });

  test("points to existing docs and owner paths", () => {
    for (const entry of specCodeMap) {
      expect(existsSync(join(repoRoot, entry.docPath))).toBe(true);
      expect(entry.ownerPaths.length).toBeGreaterThan(0);

      for (const ownerPath of entry.ownerPaths) {
        expect(existsSync(join(workspaceRoot, ownerPath))).toBe(true);
      }
    }
  });
});
