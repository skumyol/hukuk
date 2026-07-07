import { describe, expect, test } from "bun:test";
import { uploadArtifactToStorage, type ArtifactBytes } from "./promotion";

function makeArtifact(text: string): ArtifactBytes {
  return {
    filename: "test.pdf",
    mimeType: "application/pdf",
    bytes: new TextEncoder().encode(text),
  };
}

describe("artifact promotion uploader", () => {
  test("uploads bytes to presigned URL and returns sha256 + byteSize", async () => {
    const artifact = makeArtifact("test artifact content");
    const calls: Array<{ method: string; url: string; body: Buffer }> = [];

    const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
      calls.push({
        method: init?.method ?? "GET",
        url: String(url),
        body: init?.body as Buffer,
      });
      return new Response("ok", { status: 200 });
    }) as typeof fetch;

    const result = await uploadArtifactToStorage(
      { uploadUrl: "https://storage.test/upload", artifact },
      fakeFetch,
    );

    expect(result.ok).toBe(true);
    expect(result.byteSize).toBe(artifact.bytes.byteLength);
    expect(result.sha256).toHaveLength(64);
    expect(calls).toHaveLength(1);
    expect(calls[0]?.method).toBe("PUT");
    expect(calls[0]?.url).toBe("https://storage.test/upload");
  });

  test("returns error when storage upload fails", async () => {
    const artifact = makeArtifact("bad upload");

    const fakeFetch = (async () =>
      new Response("forbidden", { status: 403 })) as unknown as typeof fetch;

    const result = await uploadArtifactToStorage(
      { uploadUrl: "https://storage.test/upload", artifact },
      fakeFetch,
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("UPLOAD_FAILED");
    expect(result.reason).toContain("403");
    expect(result.sha256).toHaveLength(64);
  });

  test("returns error on network failure", async () => {
    const artifact = makeArtifact("network fail");

    const fakeFetch = (async () => {
      throw new Error("ECONNREFUSED");
    }) as unknown as typeof fetch;

    const result = await uploadArtifactToStorage(
      { uploadUrl: "https://storage.test/upload", artifact },
      fakeFetch,
    );

    expect(result.ok).toBe(false);
    expect(result.errorCode).toBe("UPLOAD_ERROR");
    expect(result.reason).toContain("ECONNREFUSED");
  });
});
