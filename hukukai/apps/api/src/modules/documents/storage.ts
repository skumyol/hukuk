import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import {
  createReadStream,
  createWriteStream,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";

// SPEC-005 §3 — Storage adapter interface
// Dev: local filesystem. Production: S3-compatible (MinIO, Cloudflare R2, AWS S3).
// The interface is designed so an S3 adapter can drop in without changing callers.

export interface StorageAdapter {
  presignUpload(storageKey: string, opts?: { expiresIn?: number }): Promise<string>;
  presignDownload(storageKey: string, opts?: { expiresIn?: number }): Promise<string>;
  getBytes(storageKey: string): Promise<Uint8Array>;
  putBytes(storageKey: string, bytes: Uint8Array): Promise<void>;
  deletePrefix?(prefix: string): Promise<number>;
  exists(storageKey: string): Promise<boolean>;
  sha256(storageKey: string): Promise<string>;
}

// --- Local filesystem adapter (dev) ---

const DEFAULT_STORAGE_DIR = resolve(process.cwd(), "..", ".storage");
const DEFAULT_PRESIGN_TTL_SECONDS = 300;
const STORAGE_SIGNING_SECRET =
  process.env.STORAGE_SIGNING_SECRET ?? process.env.JWT_SECRET ?? "hukukai-dev-storage-secret";

function signStorageUrl(storageKey: string, expiresAt: number): string {
  return createHmac("sha256", STORAGE_SIGNING_SECRET)
    .update(`${storageKey}:${expiresAt}`)
    .digest("hex");
}

function assertValidStorageKey(storageKey: string): void {
  if (!storageKey || storageKey.startsWith("/") || storageKey.includes("\0")) {
    throw new Error("Invalid storage key");
  }
}

export function verifyStorageSignature(
  storageKey: string,
  expiresAt: string,
  signature: string,
): boolean {
  const expiry = Number(expiresAt);
  if (!Number.isFinite(expiry) || expiry < Math.floor(Date.now() / 1000)) {
    return false;
  }

  const expected = signStorageUrl(storageKey, expiry);
  const expectedBuffer = Buffer.from(expected, "hex");
  const actualBuffer = Buffer.from(signature, "hex");
  return (
    expectedBuffer.length === actualBuffer.length && timingSafeEqual(expectedBuffer, actualBuffer)
  );
}

export class LocalStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;
  private readonly publicBaseUrl: string;

  constructor(opts?: { rootDir?: string; publicBaseUrl?: string }) {
    this.rootDir = resolve(opts?.rootDir ?? process.env.STORAGE_DIR ?? DEFAULT_STORAGE_DIR);
    this.publicBaseUrl =
      opts?.publicBaseUrl ?? process.env.STORAGE_PUBLIC_URL ?? "http://localhost:4000";
    mkdirSync(this.rootDir, { recursive: true });
  }

  private fullPath(storageKey: string): string {
    assertValidStorageKey(storageKey);
    const fullPath = resolve(this.rootDir, storageKey);
    const pathFromRoot = relative(this.rootDir, fullPath);
    if (
      pathFromRoot.startsWith("..") ||
      pathFromRoot === ".." ||
      pathFromRoot.startsWith(`..${sep}`)
    ) {
      throw new Error("Invalid storage key");
    }
    return fullPath;
  }

  async presignUpload(storageKey: string, opts?: { expiresIn?: number }): Promise<string> {
    const fullPath = this.fullPath(storageKey);
    mkdirSync(dirname(fullPath), { recursive: true });
    const exp = Math.floor(Date.now() / 1000) + (opts?.expiresIn ?? DEFAULT_PRESIGN_TTL_SECONDS);
    const sig = signStorageUrl(storageKey, exp);
    return `${this.publicBaseUrl}/api/storage.upload?key=${encodeURIComponent(storageKey)}&exp=${exp}&sig=${sig}`;
  }

  async presignDownload(storageKey: string, opts?: { expiresIn?: number }): Promise<string> {
    const exp = Math.floor(Date.now() / 1000) + (opts?.expiresIn ?? DEFAULT_PRESIGN_TTL_SECONDS);
    const sig = signStorageUrl(storageKey, exp);
    return `${this.publicBaseUrl}/api/storage.download?key=${encodeURIComponent(storageKey)}&exp=${exp}&sig=${sig}`;
  }

  async getBytes(storageKey: string): Promise<Uint8Array> {
    const fullPath = this.fullPath(storageKey);
    return readFileSync(fullPath);
  }

  async putBytes(storageKey: string, bytes: Uint8Array): Promise<void> {
    const fullPath = this.fullPath(storageKey);
    mkdirSync(dirname(fullPath), { recursive: true });
    const stream = createWriteStream(fullPath);
    stream.write(bytes);
    stream.end();
    await new Promise<void>((resolve, reject) => {
      stream.on("finish", resolve);
      stream.on("error", reject);
    });
  }

  async deletePrefix(prefix: string): Promise<number> {
    const normalizedPrefix = prefix.endsWith("/") ? prefix : `${prefix}/`;
    const fullPath = this.fullPath(normalizedPrefix);
    let existed = 0;
    try {
      statSync(fullPath);
      existed = 1;
    } catch {
      return 0;
    }
    rmSync(fullPath, { recursive: true, force: true });
    return existed;
  }

  async exists(storageKey: string): Promise<boolean> {
    try {
      statSync(this.fullPath(storageKey));
      return true;
    } catch {
      return false;
    }
  }

  async sha256(storageKey: string): Promise<string> {
    const fullPath = this.fullPath(storageKey);
    const hash = createHash("sha256");
    const stream = createReadStream(fullPath);
    for await (const chunk of stream) {
      hash.update(chunk as Buffer);
    }
    return hash.digest("hex");
  }
}

// --- Singleton ---

let adapter: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (!adapter) {
    adapter = new LocalStorageAdapter();
  }
  return adapter;
}

export function setStorageAdapter(a: StorageAdapter): void {
  adapter = a;
}

// --- Storage key helpers ---

export function makeStorageKey(tenantId: string, documentId: string, filename: string): string {
  const ext = filename.split(".").pop() ?? "bin";
  return `${tenantId}/${documentId}.${ext}`;
}
