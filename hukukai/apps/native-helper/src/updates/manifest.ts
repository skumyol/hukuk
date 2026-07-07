import { createHash, verify } from "node:crypto";

export type HelperUpdateChannel = "stable" | "beta";

export type HelperUpdateArtifact = {
  platform: "darwin-arm64" | "darwin-x64" | "win32-x64" | "linux-x64";
  url: string;
  sha256: string;
  byteSize: number;
};

export type HelperUpdateManifest = {
  schemaVersion: 1;
  version: string;
  channel: HelperUpdateChannel;
  minWebVersion: string;
  publishedAt: string;
  artifacts: HelperUpdateArtifact[];
  signature: string;
};

export type HelperUpdateSelection = {
  version: string;
  artifact: HelperUpdateArtifact;
};

type ManifestPayload = Omit<HelperUpdateManifest, "signature">;

function canonicalize(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;

  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
    a.localeCompare(b),
  );
  return `{${entries
    .map(([key, entryValue]) => `${JSON.stringify(key)}:${canonicalize(entryValue)}`)
    .join(",")}}`;
}

export function manifestPayload(manifest: HelperUpdateManifest): string {
  const { signature: _signature, ...payload } = manifest;
  return canonicalize(payload satisfies ManifestPayload);
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function verifyManifestSignature(
  manifest: HelperUpdateManifest,
  publicKeyPem: string,
): boolean {
  return verify(
    null,
    Buffer.from(manifestPayload(manifest)),
    publicKeyPem,
    Buffer.from(manifest.signature, "base64"),
  );
}

export function verifyArtifactHash(bytes: Uint8Array, artifact: HelperUpdateArtifact): boolean {
  return sha256Hex(bytes) === artifact.sha256;
}

export function compareSemver(a: string, b: string): number {
  const left = a.split(".").map((part) => Number.parseInt(part, 10));
  const right = b.split(".").map((part) => Number.parseInt(part, 10));
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const delta = (left[i] ?? 0) - (right[i] ?? 0);
    if (delta !== 0) return delta;
  }
  return 0;
}

export function selectCompatibleUpdate(params: {
  manifest: HelperUpdateManifest;
  currentVersion: string;
  webVersion: string;
  channel: HelperUpdateChannel;
  platform: HelperUpdateArtifact["platform"];
  publicKeyPem: string;
}): HelperUpdateSelection | null {
  const { manifest, currentVersion, webVersion, channel, platform, publicKeyPem } = params;
  if (manifest.channel !== channel) return null;
  if (compareSemver(manifest.version, currentVersion) <= 0) return null;
  if (compareSemver(webVersion, manifest.minWebVersion) < 0) return null;
  if (!verifyManifestSignature(manifest, publicKeyPem)) return null;

  const artifact = manifest.artifacts.find((candidate) => candidate.platform === platform);
  if (!artifact) return null;
  return { version: manifest.version, artifact };
}
