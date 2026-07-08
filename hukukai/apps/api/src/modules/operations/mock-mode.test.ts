import { describe, expect, test } from "bun:test";
import { readMockDataEnabled } from "./mock-mode";

describe("mock data mode", () => {
  test("is disabled by default", () => {
    expect(readMockDataEnabled({} as NodeJS.ProcessEnv)).toBe(false);
  });

  test("can be enabled outside production", () => {
    expect(
      readMockDataEnabled({
        ENABLE_MOCK_DATA: "true",
        NODE_ENV: "development",
      } as NodeJS.ProcessEnv),
    ).toBe(true);
  });

  test("is forbidden in production", () => {
    expect(() =>
      readMockDataEnabled({
        ENABLE_MOCK_DATA: "true",
        NODE_ENV: "production",
      } as NodeJS.ProcessEnv),
    ).toThrow("ENABLE_MOCK_DATA=true is forbidden");
  });
});
