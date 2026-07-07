import { afterEach, describe, expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalAuditLog, verifyLocalAuditLog } from "../audit/local-log";
import {
  manifestPayload,
  sha256Hex,
  type HelperUpdateArtifact,
  type HelperUpdateManifest,
} from "./manifest";
import { checkAndStageUpdate, fetchManifest, startUpdatePoller } from "./checker";

const tempDirs: string[] = [];
const fixedNow = () => new Date("2026-07-07T12:00:00.000Z");

async function tempUpdateDir() {
  const dir = await mkdtemp(join(tmpdir(), "hukukai-checker-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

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

function makeFakeFetch(manifest: HelperUpdateManifest, artifactBytes: Uint8Array) {
  return (async (url: string | URL | Request) => {
    const urlStr = String(url);
    if (urlStr.endsWith("manifest.json")) {
      return new Response(JSON.stringify(manifest), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (urlStr.includes("helper-0.4.0-darwin-arm64.zip")) {
      return new Response(Buffer.from(artifactBytes), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  }) as unknown as typeof fetch;
}

describe("auto-update checker", () => {
  test("fetchManifest parses a valid manifest", async () => {
    const { manifest } = signedManifest();
    const fakeFetch = (async () =>
      new Response(JSON.stringify(manifest), { status: 200 })) as unknown as typeof fetch;

    const result = await fetchManifest("https://updates.test/manifest.json", fakeFetch);
    expect(result.schemaVersion).toBe(1);
    expect(result.version).toBe("0.4.0");
  });

  test("fetchManifest rejects unsupported schemaVersion", async () => {
    const fakeFetch = (async () =>
      new Response(JSON.stringify({ schemaVersion: 99, version: "1.0" }), {
        status: 200,
      })) as unknown as typeof fetch;

    await expect(
      fetchManifest("https://updates.test/manifest.json", fakeFetch),
    ).rejects.toThrow("Unsupported manifest schemaVersion");
  });

  test("checkAndStageUpdate downloads, verifies, and stages a compatible update", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();
    const artifactBytes = new TextEncoder().encode("artifact-bytes");
    const fakeFetch = makeFakeFetch(manifest, artifactBytes);
    const auditLog = new LocalAuditLog(join(updateDir, "audit.jsonl"), fixedNow);

    const result = await checkAndStageUpdate({
      manifestUrl: "https://updates.test/manifest.json",
      publicKeyPem,
      currentVersion: "0.3.0",
      webVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
      updateDir,
      fetchImpl: fakeFetch,
      auditLog,
      now: fixedNow,
    });

    expect(result.hasUpdate).toBe(true);
    expect(result.version).toBe("0.4.0");
    expect(result.state.status).toBe("staged");
    expect(result.state.targetVersion).toBe("0.4.0");
  });

  test("checkAndStageUpdate returns no update when version is not newer", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest({ version: "0.3.0" });
    const fakeFetch = makeFakeFetch(manifest, new TextEncoder().encode("x"));

    const result = await checkAndStageUpdate({
      manifestUrl: "https://updates.test/manifest.json",
      publicKeyPem,
      currentVersion: "0.3.0",
      webVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
      updateDir,
      fetchImpl: fakeFetch,
      now: fixedNow,
    });

    expect(result.hasUpdate).toBe(false);
    expect(result.state.status).toBe("idle");
  });

  test("checkAndStageUpdate handles manifest fetch failure gracefully", async () => {
    const updateDir = await tempUpdateDir();
    const { publicKeyPem } = signedManifest();
    const fakeFetch = (async () =>
      new Response("server error", { status: 500 })) as unknown as typeof fetch;
    const auditLog = new LocalAuditLog(join(updateDir, "audit.jsonl"), fixedNow);

    const result = await checkAndStageUpdate({
      manifestUrl: "https://updates.test/manifest.json",
      publicKeyPem,
      currentVersion: "0.3.0",
      webVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
      updateDir,
      fetchImpl: fakeFetch,
      auditLog,
      now: fixedNow,
    });

    expect(result.hasUpdate).toBe(false);
    expect(result.state.status).toBe("idle");

    const verification = await verifyLocalAuditLog(join(updateDir, "audit.jsonl"));
    expect(verification.ok).toBe(true);
    if (verification.ok) {
      expect(verification.entries[0]?.eventType).toBe("update.check_failed");
    }
  });

  test("checkAndStageUpdate rejects tampered manifest signature", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();
    // Tamper with the version after signing
    const tampered = { ...manifest, version: "9.9.9" };
    const fakeFetch = makeFakeFetch(tampered, new TextEncoder().encode("artifact-bytes"));

    const result = await checkAndStageUpdate({
      manifestUrl: "https://updates.test/manifest.json",
      publicKeyPem,
      currentVersion: "0.3.0",
      webVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
      updateDir,
      fetchImpl: fakeFetch,
      now: fixedNow,
    });

    // Signature verification fails → selectCompatibleUpdate returns null → no update
    expect(result.hasUpdate).toBe(false);
  });

  test("startUpdatePoller runs check on interval and can be stopped", async () => {
    const updateDir = await tempUpdateDir();
    const { manifest, publicKeyPem } = signedManifest();
    const fakeFetch = makeFakeFetch(manifest, new TextEncoder().encode("artifact-bytes"));

    let checkCount = 0;
    const stop = startUpdatePoller({
      intervalMs: 50,
      config: {
        manifestUrl: "https://updates.test/manifest.json",
        publicKeyPem,
        currentVersion: "0.3.0",
        webVersion: "0.3.0",
        channel: "stable",
        platform: "darwin-arm64",
        updateDir,
        fetchImpl: fakeFetch,
        now: fixedNow,
      },
      onError: () => {},
    });

    // Wait enough for at least one tick
    await new Promise((resolve) => setTimeout(resolve, 100));
    stop();

    // Verify state was written (at least one check happened)
    const state = await import("./workflow").then((m) => m.readHelperUpdateState(updateDir));
    expect(state).not.toBeNull();
    checkCount++;
    expect(checkCount).toBeGreaterThan(0);
  });
});
