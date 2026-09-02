import { afterEach, describe, expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalAuditLog, verifyLocalAuditLog } from "../audit/local-log";
import {
  applyStagedHelperUpdate,
  type HelperUpdateCommandRunner,
  rollbackHelperUpdate,
} from "./apply";
import { type HelperUpdateManifest, manifestPayload, sha256Hex } from "./manifest";
import { type HelperUpdateState, readHelperUpdateState, stageHelperUpdate } from "./workflow";

const tempDirs: string[] = [];
const fixedNow = () => new Date("2026-07-07T12:00:00.000Z");

async function tempUpdateDir() {
  const dir = await mkdtemp(join(tmpdir(), "hukukai-helper-apply-"));
  tempDirs.push(dir);
  return dir;
}

function signedManifest() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const manifest: HelperUpdateManifest = {
    schemaVersion: 1,
    version: "0.4.0",
    channel: "stable",
    minWebVersion: "0.3.0",
    publishedAt: "2026-07-07T00:00:00.000Z",
    artifacts: [
      {
        platform: "darwin-arm64",
        url: "https://updates.example.test/helper-0.4.0-darwin-arm64.zip",
        sha256: sha256Hex("artifact-bytes"),
        byteSize: 14,
      },
    ],
    signature: "",
  };
  manifest.signature = sign(null, Buffer.from(manifestPayload(manifest)), privateKey).toString(
    "base64",
  );
  return {
    manifest,
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

async function stagedUpdate(updateDir: string, auditLog?: LocalAuditLog) {
  const { manifest, publicKeyPem } = signedManifest();
  return stageHelperUpdate({
    updateDir,
    manifest,
    currentVersion: "0.3.0",
    webVersion: "0.3.0",
    channel: "stable",
    platform: "darwin-arm64",
    publicKeyPem,
    fetchArtifact: async () => Buffer.from("artifact-bytes"),
    auditLog,
    now: fixedNow,
  });
}

function runnerWithFailures(failures: Record<string, { exitCode: number; stderr: string }> = {}) {
  const calls: Array<{ executable: string; args?: string[]; env: Record<string, string> }> = [];
  const runCommand: HelperUpdateCommandRunner = async (command, env) => {
    calls.push({ executable: command.executable, args: command.args, env });
    const failure = failures[command.executable];
    if (failure) return { exitCode: failure.exitCode, stdout: "", stderr: failure.stderr };
    return { exitCode: 0, stdout: "ok", stderr: "" };
  };
  return { calls, runCommand };
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("helper update apply runner", () => {
  test("applies a staged artifact after install command and health check succeed", async () => {
    const updateDir = await tempUpdateDir();
    const auditLog = new LocalAuditLog(join(updateDir, "audit.jsonl"), fixedNow);
    const staged = await stagedUpdate(updateDir, auditLog);
    const { calls, runCommand } = runnerWithFailures();

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      installCommand: { executable: "install-helper" },
      healthCheckCommand: { executable: "health-check" },
      runCommand,
      auditLog,
      now: fixedNow,
    });

    expect(state).toMatchObject({
      status: "applied",
      previousVersion: "0.3.0",
      currentVersion: "0.4.0",
    });
    expect(calls.map((call) => call.executable)).toEqual(["install-helper", "health-check"]);
    expect(calls[0]?.env.HUKUKAI_HELPER_UPDATE_ARTIFACT).toBe(staged.artifactPath ?? "");
    expect((await readHelperUpdateState(updateDir))?.status).toBe("applied");
    expect(await verifyLocalAuditLog(join(updateDir, "audit.jsonl"))).toMatchObject({ ok: true });
  });

  test("accepts a resolved platform command set", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const { calls, runCommand } = runnerWithFailures();

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      commandSet: {
        installCommand: { executable: "configured-install" },
        healthCheckCommand: { executable: "configured-health" },
      },
      runCommand,
      now: fixedNow,
    });

    expect(state.status).toBe("applied");
    expect(calls.map((call) => call.executable)).toEqual([
      "configured-install",
      "configured-health",
    ]);
  });

  test("runs configured helper restart after successful health check", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const { calls, runCommand } = runnerWithFailures();

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      installCommand: { executable: "install-helper" },
      healthCheckCommand: { executable: "health-check" },
      serviceCommandSet: {
        restartCommand: { executable: "service-helper", args: ["restart"] },
      },
      runCommand,
      now: fixedNow,
    });

    expect(state.status).toBe("applied");
    expect(calls.map((call) => [call.executable, call.args ?? []])).toEqual([
      ["install-helper", []],
      ["health-check", []],
      ["service-helper", ["restart"]],
    ]);
  });

  test("marks rollback_required when post-apply restart fails", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const { calls, runCommand } = runnerWithFailures({
      "service-helper": { exitCode: 10, stderr: "restart failed" },
    });

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      installCommand: { executable: "install-helper" },
      healthCheckCommand: { executable: "health-check" },
      serviceCommandSet: {
        restartCommand: { executable: "service-helper", args: ["restart"] },
      },
      runCommand,
      now: fixedNow,
    });

    expect(state).toMatchObject({
      status: "rollback_required",
      currentVersion: "0.4.0",
      previousVersion: "0.3.0",
    });
    expect(state.lastError).toContain("restart failed");
    expect(calls.map((call) => call.executable)).toEqual([
      "install-helper",
      "health-check",
      "service-helper",
    ]);
  });

  test("rolls back automatically when post-update health check fails", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const { calls, runCommand } = runnerWithFailures({
      "health-check": { exitCode: 42, stderr: "self-check failed" },
    });

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      installCommand: { executable: "install-helper" },
      healthCheckCommand: { executable: "health-check" },
      rollbackCommand: { executable: "rollback-helper" },
      runCommand,
      now: fixedNow,
    });

    expect(state).toMatchObject({
      status: "rolled_back",
      currentVersion: "0.3.0",
      previousVersion: "0.3.0",
    });
    expect(calls.map((call) => call.executable)).toEqual([
      "install-helper",
      "health-check",
      "rollback-helper",
    ]);
  });

  test("does not mark a version applied when install command fails", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const { calls, runCommand } = runnerWithFailures({
      "install-helper": { exitCode: 1, stderr: "permission denied" },
    });

    const state = await applyStagedHelperUpdate({
      updateDir,
      state: staged,
      installCommand: { executable: "install-helper" },
      healthCheckCommand: { executable: "health-check" },
      runCommand,
      now: fixedNow,
    });

    expect(state).toMatchObject({
      status: "rollback_required",
      currentVersion: "0.3.0",
      targetVersion: "0.4.0",
    });
    expect(state.lastError).toContain("permission denied");
    expect(calls.map((call) => call.executable)).toEqual(["install-helper"]);
  });

  test("keeps rollback_required state when rollback command fails", async () => {
    const updateDir = await tempUpdateDir();
    const staged = await stagedUpdate(updateDir);
    const rollbackRequired: HelperUpdateState = {
      ...staged,
      status: "rollback_required",
      previousVersion: "0.3.0",
      currentVersion: "0.4.0",
      lastError: "health check failed",
    };
    const { runCommand } = runnerWithFailures({
      "rollback-helper": { exitCode: 2, stderr: "restore failed" },
    });

    const state = await rollbackHelperUpdate({
      updateDir,
      state: rollbackRequired,
      rollbackCommand: { executable: "rollback-helper" },
      runCommand,
      now: fixedNow,
    });

    expect(state).toMatchObject({
      status: "rollback_required",
      currentVersion: "0.4.0",
    });
    expect(state.lastError).toContain("restore failed");
  });
});
