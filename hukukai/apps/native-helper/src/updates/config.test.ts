import { describe, expect, test } from "bun:test";
import { requireUpdateCommandSet, resolveUpdateCommandSet } from "./config";

describe("helper update command configuration", () => {
  test("resolves explicit command config for a platform", () => {
    const commandSet = resolveUpdateCommandSet({
      platform: "darwin-arm64",
      config: {
        "darwin-arm64": {
          installCommand: { executable: "/usr/local/bin/hukukai-install", args: ["--apply"] },
          healthCheckCommand: {
            executable: "/Applications/HukukAI Helper.app/Contents/MacOS/helper",
            args: ["--self-check"],
          },
          rollbackCommand: { executable: "/usr/local/bin/hukukai-install", args: ["--rollback"] },
        },
      },
      env: {},
    });

    expect(commandSet?.installCommand.executable).toBe("/usr/local/bin/hukukai-install");
    expect(commandSet?.healthCheckCommand.args).toEqual(["--self-check"]);
    expect(commandSet?.rollbackCommand?.args).toEqual(["--rollback"]);
  });

  test("resolves platform command config from newline-delimited environment args", () => {
    const commandSet = resolveUpdateCommandSet({
      platform: "win32-x64",
      env: {
        HUKUKAI_HELPER_UPDATE_WIN32_X64_INSTALL_EXECUTABLE:
          "C:\\Program Files\\HukukAI\\install-helper.exe",
        HUKUKAI_HELPER_UPDATE_WIN32_X64_INSTALL_ARGS: "/silent\n/apply",
        HUKUKAI_HELPER_UPDATE_HEALTH_EXECUTABLE: "C:\\Program Files\\HukukAI\\helper.exe",
        HUKUKAI_HELPER_UPDATE_HEALTH_ARGS: "--self-check",
        HUKUKAI_HELPER_UPDATE_WIN32_X64_ROLLBACK_EXECUTABLE:
          "C:\\Program Files\\HukukAI\\rollback-helper.exe",
      },
    });

    expect(commandSet?.installCommand.args).toEqual(["/silent", "/apply"]);
    expect(commandSet?.healthCheckCommand.executable).toBe(
      "C:\\Program Files\\HukukAI\\helper.exe",
    );
    expect(commandSet?.healthCheckCommand.args).toEqual(["--self-check"]);
    expect(commandSet?.rollbackCommand?.executable).toContain("rollback-helper.exe");
  });

  test("returns null when no platform command config exists", () => {
    expect(resolveUpdateCommandSet({ platform: "linux-x64", env: {} })).toBeNull();
  });

  test("fails closed when required install or health commands are incomplete", () => {
    expect(() =>
      requireUpdateCommandSet({
        platform: "linux-x64",
        env: {
          HUKUKAI_HELPER_UPDATE_LINUX_X64_INSTALL_EXECUTABLE: "/opt/hukukai/install-helper",
        },
      }),
    ).toThrow("health check command executable is required");

    expect(() =>
      requireUpdateCommandSet({
        platform: "linux-x64",
        env: {
          HUKUKAI_HELPER_UPDATE_HEALTH_EXECUTABLE: "/opt/hukukai/helper",
        },
      }),
    ).toThrow("install command executable is required");
  });
});
