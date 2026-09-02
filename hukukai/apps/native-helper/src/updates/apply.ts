import { stat } from "node:fs/promises";
import type { LocalAuditLog } from "../audit/local-log";
import { type HelperServiceCommandSet, runHelperServiceCommand } from "../service/control";
import type { HelperUpdateCommandSet } from "./config";
import {
  type HelperUpdateState,
  markHelperUpdateApplied,
  markHelperUpdateRollbackRequired,
  markHelperUpdateRolledBack,
  readHelperUpdateState,
  writeHelperUpdateState,
} from "./workflow";

export type HelperUpdateCommand = {
  executable: string;
  args?: string[];
  cwd?: string;
  env?: Record<string, string>;
};

export type HelperUpdateCommandResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

export type HelperUpdateCommandRunner = (
  command: HelperUpdateCommand,
  env: Record<string, string>,
) => Promise<HelperUpdateCommandResult>;

export type ApplyStagedHelperUpdateParams = {
  updateDir: string;
  state?: HelperUpdateState;
  commandSet?: HelperUpdateCommandSet;
  installCommand?: HelperUpdateCommand;
  healthCheckCommand?: HelperUpdateCommand;
  rollbackCommand?: HelperUpdateCommand;
  serviceCommandSet?: HelperServiceCommandSet;
  runCommand?: HelperUpdateCommandRunner;
  auditLog?: LocalAuditLog;
  now?: () => Date;
};

export type RollbackHelperUpdateParams = {
  updateDir: string;
  state?: HelperUpdateState;
  rollbackCommand: HelperUpdateCommand;
  runCommand?: HelperUpdateCommandRunner;
  auditLog?: LocalAuditLog;
  now?: () => Date;
};

export async function applyStagedHelperUpdate(
  params: ApplyStagedHelperUpdateParams,
): Promise<HelperUpdateState> {
  const state = params.state ?? (await requireHelperUpdateState(params.updateDir));
  requireState(state, "staged");
  if (!state.artifactPath || !state.targetVersion) {
    throw new Error("Staged helper update is missing artifactPath or targetVersion");
  }
  await ensureFileExists(state.artifactPath);

  const env = updateCommandEnv(state);
  const runCommand = params.runCommand ?? runHelperUpdateCommand;
  await params.auditLog?.append("update.apply_started", {
    currentVersion: state.currentVersion,
    targetVersion: state.targetVersion,
    artifactPath: state.artifactPath,
  });
  const commandSet = normalizeCommandSet(params);

  const installResult = await runCommand(commandSet.installCommand, env);
  if (installResult.exitCode !== 0) {
    return markHelperUpdateRollbackRequired({
      updateDir: params.updateDir,
      state,
      auditLog: params.auditLog,
      now: params.now,
      reason: commandFailureReason("install", installResult),
    });
  }

  const applied = await markHelperUpdateApplied({
    updateDir: params.updateDir,
    state,
    auditLog: params.auditLog,
    now: params.now,
  });

  const appliedEnv = updateCommandEnv(applied);
  const healthResult = await runCommand(commandSet.healthCheckCommand, appliedEnv);
  if (healthResult.exitCode === 0) {
    try {
      await runHelperServiceCommand({
        command: params.serviceCommandSet?.restartCommand,
        kind: "restartCommand",
        runCommand,
        env: appliedEnv,
      });
      return applied;
    } catch (error) {
      return markHelperUpdateRollbackRequired({
        updateDir: params.updateDir,
        state: applied,
        auditLog: params.auditLog,
        now: params.now,
        reason: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const rollbackRequired = await markHelperUpdateRollbackRequired({
    updateDir: params.updateDir,
    state: applied,
    auditLog: params.auditLog,
    now: params.now,
    reason: commandFailureReason("health_check", healthResult),
  });

  if (!commandSet.rollbackCommand) return rollbackRequired;
  return rollbackHelperUpdate({
    updateDir: params.updateDir,
    state: rollbackRequired,
    rollbackCommand: commandSet.rollbackCommand,
    runCommand,
    auditLog: params.auditLog,
    now: params.now,
  });
}

function normalizeCommandSet(params: ApplyStagedHelperUpdateParams): HelperUpdateCommandSet {
  if (params.commandSet) return params.commandSet;
  if (!params.installCommand || !params.healthCheckCommand) {
    throw new Error("installCommand and healthCheckCommand are required without commandSet");
  }
  return {
    installCommand: params.installCommand,
    healthCheckCommand: params.healthCheckCommand,
    rollbackCommand: params.rollbackCommand,
  };
}

export async function rollbackHelperUpdate(
  params: RollbackHelperUpdateParams,
): Promise<HelperUpdateState> {
  const state = params.state ?? (await requireHelperUpdateState(params.updateDir));
  requireState(state, "rollback_required");

  const runCommand = params.runCommand ?? runHelperUpdateCommand;
  const rollbackResult = await runCommand(params.rollbackCommand, updateCommandEnv(state));
  if (rollbackResult.exitCode === 0) {
    return markHelperUpdateRolledBack({
      updateDir: params.updateDir,
      state,
      auditLog: params.auditLog,
      now: params.now,
    });
  }

  const failed = await writeHelperUpdateState(params.updateDir, {
    ...state,
    status: "rollback_required",
    lastError: commandFailureReason("rollback", rollbackResult),
    updatedAt: (params.now ?? (() => new Date()))().toISOString(),
  });
  await params.auditLog?.append("update.rollback_failed", {
    currentVersion: failed.currentVersion,
    targetVersion: failed.targetVersion,
    previousVersion: failed.previousVersion,
    reason: failed.lastError,
  });
  return failed;
}

export async function runHelperUpdateCommand(
  command: HelperUpdateCommand,
  env: Record<string, string>,
): Promise<HelperUpdateCommandResult> {
  if (!command.executable.trim()) throw new Error("Update command executable is required");
  const proc = Bun.spawn({
    cmd: [command.executable, ...(command.args ?? [])],
    cwd: command.cwd,
    env: { ...process.env, ...env, ...(command.env ?? {}) },
    stdout: "pipe",
    stderr: "pipe",
  });

  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { exitCode, stdout, stderr };
}

async function requireHelperUpdateState(updateDir: string): Promise<HelperUpdateState> {
  const state = await readHelperUpdateState(updateDir);
  if (!state) throw new Error("No helper update state exists");
  return state;
}

function requireState(state: HelperUpdateState, expected: HelperUpdateState["status"]): void {
  if (state.status !== expected) {
    throw new Error(`Expected ${expected} update state, received ${state.status}`);
  }
}

async function ensureFileExists(path: string): Promise<void> {
  const info = await stat(path);
  if (!info.isFile()) throw new Error(`Update artifact is not a file: ${path}`);
}

function updateCommandEnv(state: HelperUpdateState): Record<string, string> {
  return {
    HUKUKAI_HELPER_CURRENT_VERSION: state.currentVersion,
    HUKUKAI_HELPER_TARGET_VERSION: state.targetVersion ?? "",
    HUKUKAI_HELPER_PREVIOUS_VERSION: state.previousVersion ?? "",
    HUKUKAI_HELPER_UPDATE_ARTIFACT: state.artifactPath ?? "",
    HUKUKAI_HELPER_UPDATE_MANIFEST: state.manifestPath ?? "",
  };
}

function commandFailureReason(kind: string, result: HelperUpdateCommandResult): string {
  const detail = result.stderr.trim() || result.stdout.trim() || "no output";
  return `${kind} command failed with exit ${result.exitCode}: ${detail}`;
}
