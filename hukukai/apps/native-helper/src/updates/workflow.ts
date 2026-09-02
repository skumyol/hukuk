import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { LocalAuditLog } from "../audit/local-log";
import {
  type HelperUpdateArtifact,
  type HelperUpdateChannel,
  type HelperUpdateManifest,
  selectCompatibleUpdate,
  verifyArtifactHash,
} from "./manifest";

const STATE_FILE_NAME = "update-state.json";

export type HelperUpdateStateStatus =
  | "idle"
  | "staged"
  | "applied"
  | "rollback_required"
  | "rolled_back"
  | "failed";

export type HelperUpdateState = {
  status: HelperUpdateStateStatus;
  currentVersion: string;
  targetVersion?: string;
  channel: HelperUpdateChannel;
  platform: HelperUpdateArtifact["platform"];
  artifactPath?: string;
  manifestPath?: string;
  previousVersion?: string;
  lastError?: string;
  updatedAt: string;
};

export type HelperUpdatePlan = {
  version: string;
  artifact: HelperUpdateArtifact;
  artifactPath: string;
  manifestPath: string;
};

export type StageHelperUpdateParams = {
  updateDir: string;
  manifest: HelperUpdateManifest;
  currentVersion: string;
  webVersion: string;
  channel: HelperUpdateChannel;
  platform: HelperUpdateArtifact["platform"];
  publicKeyPem: string;
  fetchArtifact: (artifact: HelperUpdateArtifact) => Promise<Uint8Array>;
  auditLog?: LocalAuditLog;
  now?: () => Date;
};

export function helperUpdateStatePath(updateDir: string): string {
  return join(updateDir, STATE_FILE_NAME);
}

export function planHelperUpdate(params: Omit<StageHelperUpdateParams, "fetchArtifact" | "now">) {
  const selected = selectCompatibleUpdate(params);
  if (!selected) return null;

  const stageDir = join(params.updateDir, selected.version, selected.artifact.platform);
  return {
    version: selected.version,
    artifact: selected.artifact,
    artifactPath: join(stageDir, safeArtifactFileName(selected.artifact.url)),
    manifestPath: join(stageDir, "manifest.json"),
  } satisfies HelperUpdatePlan;
}

export async function readHelperUpdateState(updateDir: string): Promise<HelperUpdateState | null> {
  try {
    return JSON.parse(
      await readFile(helperUpdateStatePath(updateDir), "utf8"),
    ) as HelperUpdateState;
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

export async function writeHelperUpdateState(
  updateDir: string,
  state: HelperUpdateState,
): Promise<HelperUpdateState> {
  await mkdir(updateDir, { recursive: true });
  const statePath = helperUpdateStatePath(updateDir);
  const tempPath = `${statePath}.tmp`;
  await writeFile(tempPath, `${JSON.stringify(state, null, 2)}\n`);
  await rename(tempPath, statePath);
  return state;
}

export async function stageHelperUpdate(
  params: StageHelperUpdateParams,
): Promise<HelperUpdateState> {
  const now = params.now ?? (() => new Date());
  const plan = planHelperUpdate(params);
  if (!plan) {
    const state = await writeHelperUpdateState(params.updateDir, {
      status: "idle",
      currentVersion: params.currentVersion,
      channel: params.channel,
      platform: params.platform,
      updatedAt: now().toISOString(),
    });
    await params.auditLog?.append("update.failed", {
      status: "idle",
      currentVersion: params.currentVersion,
      channel: params.channel,
      platform: params.platform,
      reason: "no_compatible_update",
    });
    return state;
  }

  try {
    const artifactBytes = await params.fetchArtifact(plan.artifact);
    if (!verifyArtifactHash(artifactBytes, plan.artifact)) {
      throw new Error("Artifact SHA-256 does not match the signed manifest");
    }

    await mkdir(join(params.updateDir, plan.version, plan.artifact.platform), { recursive: true });
    await writeFile(plan.artifactPath, artifactBytes);
    await writeFile(plan.manifestPath, `${JSON.stringify(params.manifest, null, 2)}\n`);

    const state = await writeHelperUpdateState(params.updateDir, {
      status: "staged",
      currentVersion: params.currentVersion,
      targetVersion: plan.version,
      channel: params.channel,
      platform: params.platform,
      artifactPath: plan.artifactPath,
      manifestPath: plan.manifestPath,
      updatedAt: now().toISOString(),
    });
    await params.auditLog?.append("update.staged", {
      currentVersion: params.currentVersion,
      targetVersion: plan.version,
      channel: params.channel,
      platform: params.platform,
      artifactSha256: plan.artifact.sha256,
      artifactPath: plan.artifactPath,
    });
    return state;
  } catch (error) {
    const lastError = error instanceof Error ? error.message : String(error);
    const state = await writeHelperUpdateState(params.updateDir, {
      status: "failed",
      currentVersion: params.currentVersion,
      targetVersion: plan.version,
      channel: params.channel,
      platform: params.platform,
      lastError,
      updatedAt: now().toISOString(),
    });
    await params.auditLog?.append("update.failed", {
      currentVersion: params.currentVersion,
      targetVersion: plan.version,
      channel: params.channel,
      platform: params.platform,
      reason: lastError,
    });
    return state;
  }
}

export async function markHelperUpdateApplied(params: {
  updateDir: string;
  state?: HelperUpdateState;
  auditLog?: LocalAuditLog;
  now?: () => Date;
}): Promise<HelperUpdateState> {
  const now = params.now ?? (() => new Date());
  const state = params.state ?? (await requireHelperUpdateState(params.updateDir));
  requireState(state, "staged");

  const nextState = await writeHelperUpdateState(params.updateDir, {
    ...state,
    status: "applied",
    previousVersion: state.currentVersion,
    currentVersion: state.targetVersion ?? state.currentVersion,
    updatedAt: now().toISOString(),
  });
  await params.auditLog?.append("update.applied", {
    previousVersion: nextState.previousVersion,
    currentVersion: nextState.currentVersion,
    targetVersion: nextState.targetVersion,
    artifactPath: nextState.artifactPath,
  });
  return nextState;
}

export async function markHelperUpdateRollbackRequired(params: {
  updateDir: string;
  reason: string;
  state?: HelperUpdateState;
  auditLog?: LocalAuditLog;
  now?: () => Date;
}): Promise<HelperUpdateState> {
  const now = params.now ?? (() => new Date());
  const state = params.state ?? (await requireHelperUpdateState(params.updateDir));
  if (state.status !== "applied" && state.status !== "staged") {
    throw new Error(`Cannot request rollback from ${state.status} update state`);
  }

  const nextState = await writeHelperUpdateState(params.updateDir, {
    ...state,
    status: "rollback_required",
    lastError: params.reason,
    updatedAt: now().toISOString(),
  });
  await params.auditLog?.append("update.rollback_required", {
    currentVersion: nextState.currentVersion,
    targetVersion: nextState.targetVersion,
    previousVersion: nextState.previousVersion,
    reason: params.reason,
  });
  return nextState;
}

export async function markHelperUpdateRolledBack(params: {
  updateDir: string;
  state?: HelperUpdateState;
  auditLog?: LocalAuditLog;
  now?: () => Date;
}): Promise<HelperUpdateState> {
  const now = params.now ?? (() => new Date());
  const state = params.state ?? (await requireHelperUpdateState(params.updateDir));
  requireState(state, "rollback_required");

  const nextState = await writeHelperUpdateState(params.updateDir, {
    ...state,
    status: "rolled_back",
    currentVersion: state.previousVersion ?? state.currentVersion,
    updatedAt: now().toISOString(),
  });
  await params.auditLog?.append("update.rolled_back", {
    currentVersion: nextState.currentVersion,
    targetVersion: nextState.targetVersion,
    previousVersion: nextState.previousVersion,
  });
  return nextState;
}

async function requireHelperUpdateState(updateDir: string): Promise<HelperUpdateState> {
  const state = await readHelperUpdateState(updateDir);
  if (!state) throw new Error("No helper update state exists");
  return state;
}

function requireState(state: HelperUpdateState, expected: HelperUpdateStateStatus): void {
  if (state.status !== expected) {
    throw new Error(`Expected ${expected} update state, received ${state.status}`);
  }
}

function safeArtifactFileName(url: string): string {
  const fileName = basename(new URL(url).pathname);
  return fileName || "helper-update.artifact";
}

function isNotFound(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "ENOENT"
  );
}
