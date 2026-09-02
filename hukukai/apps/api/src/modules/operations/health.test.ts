import { describe, expect, it } from "bun:test";
import { type ComponentStatus, healthStatusToHttpStatus } from "./health";

describe("health", () => {
  it("returns 200 for ok status", () => {
    expect(healthStatusToHttpStatus("ok" as ComponentStatus)).toBe(200);
  });

  it("returns 200 for degraded status", () => {
    expect(healthStatusToHttpStatus("degraded" as ComponentStatus)).toBe(200);
  });

  it("returns 503 for down status", () => {
    expect(healthStatusToHttpStatus("down" as ComponentStatus)).toBe(503);
  });
});
