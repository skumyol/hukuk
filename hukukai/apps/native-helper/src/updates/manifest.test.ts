import { describe, expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  manifestPayload,
  selectCompatibleUpdate,
  sha256Hex,
  verifyArtifactHash,
  verifyManifestSignature,
  type HelperUpdateManifest,
} from "./manifest";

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

describe("helper update manifest verification", () => {
  test("accepts a signed manifest", () => {
    const { manifest, publicKeyPem } = signedManifest();
    expect(verifyManifestSignature(manifest, publicKeyPem)).toBe(true);
  });

  test("rejects tampered manifest content", () => {
    const { manifest, publicKeyPem } = signedManifest();
    const tampered = { ...manifest, version: "9.9.9" };
    expect(verifyManifestSignature(tampered, publicKeyPem)).toBe(false);
  });

  test("verifies artifact hash before applying update", () => {
    const { manifest } = signedManifest();
    expect(verifyArtifactHash(Buffer.from("artifact-bytes"), manifest.artifacts[0])).toBe(true);
    expect(verifyArtifactHash(Buffer.from("tampered"), manifest.artifacts[0])).toBe(false);
  });

  test("selects only compatible channel, version, web version, and platform", () => {
    const { manifest, publicKeyPem } = signedManifest();
    const selected = selectCompatibleUpdate({
      manifest,
      currentVersion: "0.3.0",
      webVersion: "0.3.0",
      channel: "stable",
      platform: "darwin-arm64",
      publicKeyPem,
    });

    expect(selected?.version).toBe("0.4.0");
    expect(selected?.artifact.platform).toBe("darwin-arm64");
  });

  test("rejects wrong channel and older versions", () => {
    const { manifest, publicKeyPem } = signedManifest();
    expect(
      selectCompatibleUpdate({
        manifest,
        currentVersion: "0.3.0",
        webVersion: "0.3.0",
        channel: "beta",
        platform: "darwin-arm64",
        publicKeyPem,
      }),
    ).toBeNull();

    expect(
      selectCompatibleUpdate({
        manifest,
        currentVersion: "0.4.0",
        webVersion: "0.3.0",
        channel: "stable",
        platform: "darwin-arm64",
        publicKeyPem,
      }),
    ).toBeNull();
  });
});
