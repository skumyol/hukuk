import type { HelperUpdateArtifact } from "./manifest";
import type { HelperUpdateCommand } from "./apply";

export type HelperUpdateCommandSet = {
  installCommand: HelperUpdateCommand;
  healthCheckCommand: HelperUpdateCommand;
  rollbackCommand?: HelperUpdateCommand;
};

export type HelperUpdatePlatform = HelperUpdateArtifact["platform"];

export type HelperUpdateCommandConfig = Partial<
  Record<HelperUpdatePlatform, HelperUpdateCommandSet>
>;

type EnvSource = Record<string, string | undefined>;

const platformEnvPrefixes: Record<HelperUpdatePlatform, string> = {
  "darwin-arm64": "DARWIN_ARM64",
  "darwin-x64": "DARWIN_X64",
  "win32-x64": "WIN32_X64",
  "linux-x64": "LINUX_X64",
};

export function resolveUpdateCommandSet(params: {
  platform: HelperUpdatePlatform;
  config?: HelperUpdateCommandConfig;
  env?: EnvSource;
}): HelperUpdateCommandSet | null {
  const configured = params.config?.[params.platform];
  if (configured) return validateCommandSet(configured, params.platform);

  const envCommandSet = commandSetFromEnv(params.platform, params.env ?? process.env);
  return envCommandSet ? validateCommandSet(envCommandSet, params.platform) : null;
}

export function requireUpdateCommandSet(params: {
  platform: HelperUpdatePlatform;
  config?: HelperUpdateCommandConfig;
  env?: EnvSource;
}): HelperUpdateCommandSet {
  const commandSet = resolveUpdateCommandSet(params);
  if (!commandSet) {
    throw new Error(`No helper update command set configured for ${params.platform}`);
  }
  return commandSet;
}

function commandSetFromEnv(
  platform: HelperUpdatePlatform,
  env: EnvSource,
): HelperUpdateCommandSet | null {
  const platformPrefix = `HUKUKAI_HELPER_UPDATE_${platformEnvPrefixes[platform]}`;
  const installCommand = commandFromEnv(env, `${platformPrefix}_INSTALL`);
  const healthCheckCommand =
    commandFromEnv(env, `${platformPrefix}_HEALTH`) ??
    commandFromEnv(env, "HUKUKAI_HELPER_UPDATE_HEALTH");
  const rollbackCommand = commandFromEnv(env, `${platformPrefix}_ROLLBACK`);
  if (!installCommand && !healthCheckCommand && !rollbackCommand) return null;
  return {
    installCommand: installCommand ?? { executable: "" },
    healthCheckCommand: healthCheckCommand ?? { executable: "" },
    rollbackCommand: rollbackCommand ?? undefined,
  };
}

function commandFromEnv(env: EnvSource, prefix: string): HelperUpdateCommand | null {
  const executable = env[`${prefix}_EXECUTABLE`]?.trim();
  if (!executable) return null;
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

function validateCommandSet(
  commandSet: HelperUpdateCommandSet,
  platform: HelperUpdatePlatform,
): HelperUpdateCommandSet {
  assertCommand(commandSet.installCommand, `${platform} install`);
  assertCommand(commandSet.healthCheckCommand, `${platform} health check`);
  if (commandSet.rollbackCommand) assertCommand(commandSet.rollbackCommand, `${platform} rollback`);
  return commandSet;
}

function assertCommand(command: HelperUpdateCommand, label: string): void {
  if (!command.executable.trim()) {
    throw new Error(`Helper update ${label} command executable is required`);
  }
  if (command.args?.some((arg) => arg.length === 0)) {
    throw new Error(`Helper update ${label} command args must not contain empty values`);
  }
}
