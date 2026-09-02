import type { HelperUpdateCommand, HelperUpdateCommandResult } from "../updates/apply";

export type HelperServiceCommandSet = {
  installAutostartCommand?: HelperUpdateCommand;
  uninstallAutostartCommand?: HelperUpdateCommand;
  restartCommand?: HelperUpdateCommand;
  stopCommand?: HelperUpdateCommand;
};

export type HelperServiceCommandRunner = (
  command: HelperUpdateCommand,
  env: Record<string, string>,
) => Promise<HelperUpdateCommandResult>;

type EnvSource = Record<string, string | undefined>;

export function resolveHelperServiceCommandSet(
  env: EnvSource = process.env,
): HelperServiceCommandSet {
  return {
    installAutostartCommand: commandFromEnv(env, "HUKUKAI_HELPER_SERVICE_INSTALL_AUTOSTART"),
    uninstallAutostartCommand: commandFromEnv(env, "HUKUKAI_HELPER_SERVICE_UNINSTALL_AUTOSTART"),
    restartCommand: commandFromEnv(env, "HUKUKAI_HELPER_SERVICE_RESTART"),
    stopCommand: commandFromEnv(env, "HUKUKAI_HELPER_SERVICE_STOP"),
  };
}

export async function runHelperServiceCommand(params: {
  command: HelperUpdateCommand | undefined;
  kind: keyof HelperServiceCommandSet;
  runCommand: HelperServiceCommandRunner;
  env?: Record<string, string>;
}): Promise<HelperUpdateCommandResult | null> {
  if (!params.command) return null;
  const result = await params.runCommand(params.command, params.env ?? {});
  if (result.exitCode !== 0) {
    const detail = result.stderr.trim() || result.stdout.trim() || "no output";
    throw new Error(`${params.kind} failed with exit ${result.exitCode}: ${detail}`);
  }
  return result;
}

function commandFromEnv(env: EnvSource, prefix: string): HelperUpdateCommand | undefined {
  const executable = env[`${prefix}_EXECUTABLE`]?.trim();
  if (!executable) return undefined;
  return {
    executable,
    args: parseArgs(env[`${prefix}_ARGS`]),
    cwd: env[`${prefix}_CWD`]?.trim() || undefined,
  };
}

function parseArgs(raw: string | undefined): string[] | undefined {
  if (!raw?.trim()) return undefined;
  return raw
    .split("\n")
    .map((arg) => arg.trim())
    .filter(Boolean);
}
