import { describe, expect, test } from "bun:test";
import { buildTaskList, getKindConfig } from ".";

describe("Slice 6 queue handlers", () => {
  test("registers executable Graphile handlers for compliance and backup job kinds", () => {
    const taskList = buildTaskList() as Record<string, unknown>;

    expect(taskList.backup).toBeFunction();
    expect(taskList.tenant_export).toBeFunction();
    expect(taskList.tenant_shred).toBeFunction();
    expect(taskList.retention_sweep).toBeFunction();
  });

  test("uses conservative retry/concurrency settings for destructive compliance jobs", () => {
    expect(getKindConfig("tenant_export")).toMatchObject({ maxAttempts: 2, concurrency: 1 });
    expect(getKindConfig("retention_sweep")).toMatchObject({ maxAttempts: 2, concurrency: 1 });
    expect(getKindConfig("tenant_shred")).toMatchObject({
      maxAttempts: 1,
      concurrency: 1,
    });
  });
});
