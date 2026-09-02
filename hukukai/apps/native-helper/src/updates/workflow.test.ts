import { afterEach, describe, expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalAuditLog, verifyLocalAuditLog } from "../audit/local-log";
import {
  type HelperUpdateArtifact,
  type HelperUpdateManifest,
  manifestPayload,
  sha256Hex,
} from "./manifest";
import {
  helperUpdateStatePath,
  markHelperUpdateApplied,
  markHelperUpdateRollbackRequired,
  markHelperUpdateRolledBack,
  readHelperUpdateState,
  stageHelperUpdate,
} from "./workflow";

const tempDirs: string[] = [];
const fixedNow = () => new Date("2026-07-07T12:00:00.000Z");

async function tempUpdateDir() {
  const dir = await mkdtemp(join(tmpdir(), "hukukai-helper-update-"));
  tempDirs.push(dir);
  return dir;
}

function signedManifest(overrides: Partial<HelperUpdateManifest> = {}) {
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
    ...overrides,
  };
  manifest.signature = sign(null, Buffer.from(manifestPayload(manifest)), privateKey).toString(
    "base64",
  );

  return {
    manifest,
    publicKeyPem: publicKey.export({ type: "spki", format: "pem" }).toString(),
  };
}

function stageParams(updateDir: string, manifest: HelperUpdateManifest, publicKeyPem: string) {
  return {
    updateDir,
    manifest,
    currentVersion: "0.3.0",
    webVersion: "0.3.0",
    channel: "stable" as const,
    platform: "darwin-arm64" as const,
    publicKeyPem,
    fetchArtifact: async (_artifact: HelperUpdateArtifact) => Buffer.from("artifact-bytes"),
    now: fixedNow,
  };
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("helper update workflow", () => {
  test("stages a signed compatible artifact and persists update state", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();

    const state = await stageHelperUpdate(stageParams(updateDir, manifest, publicKeyPem));

    expect(state.status).toBe("staged");
    expect(state.currentVersion).toBe("0.3.0");
    expect(state.targetVersion).toBe("0.4.0");
    expect(state.artifactPath).toEndWith("helper-0.4.0-darwin-arm64.zip");
    expect(await readFile(state.artifactPath ?? "", "utf8")).toBe("artifact-bytes");

    const persisted = await readHelperUpdateState(updateDir);
    expect(persisted).toEqual(state);
    expect(await readFile(helperUpdateStatePath(updateDir), "utf8")).toContain(
      '"status": "staged"',
    );
  });

  test("rejects a corrupted artifact without leaving staged state", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();

    const state = await stageHelperUpdate({
      ...stageParams(updateDir, manifest, publicKeyPem),
      fetchArtifact: async () => Buffer.from("tampered"),
    });

    expect(state.status).toBe("failed");
    expect(state.lastError).toContain("SHA-256");
    expect(state.artifactPath).toBeUndefined();
    expect((await readHelperUpdateState(updateDir))?.status).toBe("failed");
  });

  test("writes idle state when no compatible update exists", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest({ version: "0.3.0" });

    const state = await stageHelperUpdate(stageParams(updateDir, manifest, publicKeyPem));

    expect(state).toMatchObject({
      status: "idle",
      currentVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
    });
  });

  test("tracks apply and rollback state transitions", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();
    const auditLog = new LocalAuditLog(join(updateDir, "audit.jsonl"), fixedNow);
    const staged = await stageHelperUpdate({
      ...stageParams(updateDir, manifest, publicKeyPem),
      auditLog,
    });

    const applied = await markHelperUpdateApplied({
      updateDir,
      state: staged,
      auditLog,
      now: fixedNow,
    });
    expect(applied).toMatchObject({
      status: "applied",
      previousVersion: "0.3.0",
      currentVersion: "0.4.0",
    });

    const rollbackRequired = await markHelperUpdateRollbackRequired({
      updateDir,
      state: applied,
      auditLog,
      reason: "post-update health check failed",
      now: fixedNow,
    });
    expect(rollbackRequired).toMatchObject({
      status: "rollback_required",
      lastError: "post-update health check failed",
    });

    const rolledBack = await markHelperUpdateRolledBack({
      updateDir,
      state: rollbackRequired,
      auditLog,
      now: fixedNow,
    });
    expect(rolledBack).toMatchObject({
      status: "rolled_back",
      currentVersion: "0.3.0",
    });
    expect((await readHelperUpdateState(updateDir))?.status).toBe("rolled_back");
    const verification = await verifyLocalAuditLog(join(updateDir, "audit.jsonl"));
    expect(verification).toMatchObject({ ok: true });
    if (verification.ok) {
      expect(verification.entries.map((entry) => entry.eventType)).toEqual([
        "update.staged",
        "update.applied",
        "update.rollback_required",
        "update.rolled_back",
      ]);
    }
  });
});
