import { createHash } from "node:crypto";

export type ArtifactBytes = {
  filename: string;
  mimeType: string;
  bytes: Uint8Array;
};

export type PromoteArtifactParams = {
  uploadUrl: string;
  artifact: ArtifactBytes;
};

export type PromoteArtifactResult = {
  ok: boolean;
  sha256: string;
  byteSize: number;
  errorCode?: string;
  reason?: string;
};

export type ArtifactUploader = (params: PromoteArtifactParams) => Promise<PromoteArtifactResult>;

export async function uploadArtifactToStorage(
  params: PromoteArtifactParams,
  fetchImpl: typeof fetch = fetch,
): Promise<PromoteArtifactResult> {
  const { uploadUrl, artifact } = params;
  const sha256 = hashSha256(artifact.bytes);

  try {
    const resp = await fetchImpl(uploadUrl, {
      method: "PUT",
      headers: {
        "Content-Type": artifact.mimeType,
        "Content-Length": String(artifact.bytes.byteLength),
      },
      body: Buffer.from(artifact.bytes),
    });

    if (!resp.ok) {
      return {
        ok: false,
        sha256,
        byteSize: artifact.bytes.byteLength,
        errorCode: "UPLOAD_FAILED",
        reason: `Storage upload returned ${resp.status}: ${await resp.text().catch(() => "unknown")}`,
      };
    }
  } catch (err) {
    return {
      ok: false,
      sha256,
      byteSize: artifact.bytes.byteLength,
      errorCode: "UPLOAD_ERROR",
      reason: err instanceof Error ? err.message : String(err),
    };
  }

  return {
    ok: true,
    sha256,
    byteSize: artifact.bytes.byteLength,
  };
}

function hashSha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}
