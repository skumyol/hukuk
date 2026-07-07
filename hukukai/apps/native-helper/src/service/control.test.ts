import { describe, expect, test } from "bun:test";
import { resolveHelperServiceCommandSet, runHelperServiceCommand } from "./control";

describe("helper service control commands", () => {
  test("resolves autostart and restart commands from env", () => {
    const commands = resolveHelperServiceCommandSet({
      HUKUKAI_HELPER_SERVICE_INSTALL_AUTOSTART_EXECUTABLE: "/usr/local/bin/hukukai-service",
      HUKUKAI_HELPER_SERVICE_INSTALL_AUTOSTART_ARGS: "install\nautostart",
      HUKUKAI_HELPER_SERVICE_RESTART_EXECUTABLE: "/usr/local/bin/hukukai-service",
      HUKUKAI_HELPER_SERVICE_RESTART_ARGS: "restart",
      HUKUKAI_HELPER_SERVICE_STOP_EXECUTABLE: "/usr/local/bin/hukukai-service",
      HUKUKAI_HELPER_SERVICE_STOP_ARGS: "stop",
    });

    expect(commands.installAutostartCommand?.args).toEqual(["install", "autostart"]);
    expect(commands.restartCommand).toMatchObject({
      executable: "/usr/local/bin/hukukai-service",
      args: ["restart"],
    });
    expect(commands.stopCommand?.args).toEqual(["stop"]);
    expect(commands.uninstallAutostartCommand).toBeUndefined();
  });

  test("no-ops when a service command is not configured", async () => {
    const result = await runHelperServiceCommand({
      command: undefined,
      kind: "restartCommand",
      runCommand: async () => ({ exitCode: 0, stdout: "ok", stderr: "" }),
    });

    expect(result).toBeNull();
  });

  test("fails when configured service command exits non-zero", async () => {
    await expect(
      runHelperServiceCommand({
        command: { executable: "service-helper", args: ["restart"] },
        kind: "restartCommand",
        runCommand: async () => ({ exitCode: 12, stdout: "", stderr: "restart failed" }),
      }),
    ).rejects.toThrow("restart failed");
  });
});
