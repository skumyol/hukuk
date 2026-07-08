import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalStorageAdapter, verifyStorageSignature } from "./storage";

const tempDirs: string[] = [];

function makeAdapter(): LocalStorageAdapter {
  const rootDir = mkdtempSync(join(tmpdir(), "hukukai-storage-"));
  tempDirs.push(rootDir);
  return new LocalStorageAdapter({ rootDir, publicBaseUrl: "http://localhost:4000" });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("LocalStorageAdapter", () => {
  test("persists bytes and computes the stored SHA-256", async () => {
    const storage = makeAdapter();
    const key = "tenant-1/document-1.txt";
    const bytes = new TextEncoder().encode("hello");

    await storage.putBytes(key, bytes);

    expect(await storage.exists(key)).toBe(true);
    expect(new TextDecoder().decode(await storage.getBytes(key))).toBe("hello");
    expect(await storage.sha256(key)).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );
  });

  test("generates signed upload URLs that verify until expiry", async () => {
    const storage = makeAdapter();
    const uploadUrl = await storage.presignUpload("tenant-1/document-1.pdf", { expiresIn: 60 });
    const url = new URL(uploadUrl);

    expect(url.pathname).toBe("/api/storage.upload");
    expect(
      verifyStorageSignature(
        url.searchParams.get("key") ?? "",
        url.searchParams.get("exp") ?? "",
        url.searchParams.get("sig") ?? "",
      ),
    ).toBe(true);
  });

  test("rejects expired storage signatures", async () => {
    const storage = makeAdapter();
    const uploadUrl = await storage.presignUpload("tenant-1/document-1.pdf", { expiresIn: -1 });
    const url = new URL(uploadUrl);

    expect(
      verifyStorageSignature(
        url.searchParams.get("key") ?? "",
        url.searchParams.get("exp") ?? "",
        url.searchParams.get("sig") ?? "",
      ),
    ).toBe(false);
  });

  test("rejects path traversal storage keys", async () => {
    const storage = makeAdapter();

    await expect(storage.putBytes("../outside.txt", new Uint8Array([1]))).rejects.toThrow(
      "Invalid storage key",
    );
    await expect(storage.putBytes("/outside.txt", new Uint8Array([1]))).rejects.toThrow(
      "Invalid storage key",
    );
  });

  test("deletes all objects under a tenant prefix", async () => {
    const storage = makeAdapter();
    await storage.putBytes("tenant-1/documents/one.txt", new TextEncoder().encode("one"));
    await storage.putBytes("tenant-1/documents/two.txt", new TextEncoder().encode("two"));
    await storage.putBytes("tenant-2/documents/one.txt", new TextEncoder().encode("other"));

    expect(await storage.deletePrefix("tenant-1")).toBe(1);

    expect(await storage.exists("tenant-1/documents/one.txt")).toBe(false);
    expect(await storage.exists("tenant-1/documents/two.txt")).toBe(false);
    expect(await storage.exists("tenant-2/documents/one.txt")).toBe(true);
  });
});
