import { describe, expect, test } from "bun:test";
import { mockDashboard } from "./index";

describe("mockDashboard contract seed", () => {
  test("contains the initial ERP metrics and work queue", () => {
    expect(mockDashboard.metrics.length).toBeGreaterThan(0);
    expect(mockDashboard.workQueue.some((item) => item.risk === "high")).toBe(true);
  });
});
