import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, mkdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

// SPEC-005 §3 — Storage adapter interface
// Dev: local filesystem. Production: S3-compatible (MinIO, Cloudflare R2, AWS S3).
// The interface is designed so an S3 adapter can drop in without changing callers.

export interface StorageAdapter {
  presignUpload(storageKey: string, opts?: { expiresIn?: number }): Promise<string>;
  presignDownload(storageKey: string, opts?: { expiresIn?: number }): Promise<string>;
  getBytes(storageKey: string): Promise<Uint8Array>;
  putBytes(storageKey: string, bytes: Uint8Array): Promise<void>;
  exists(storageKey: string): Promise<boolean>;
  sha256(storageKey: string): Promise<string>;
}

// --- Local filesystem adapter (dev) ---

const DEFAULT_STORAGE_DIR = resolve(process.cwd(), "..", ".storage");

export class LocalStorageAdapter implements StorageAdapter {
  private readonly rootDir: string;
  private readonly publicBaseUrl: string;

  constructor(opts?: { rootDir?: string; publicBaseUrl?: string }) {
    this.rootDir = opts?.rootDir ?? process.env.STORAGE_DIR ?? DEFAULT_STORAGE_DIR;
    this.publicBaseUrl =
      opts?.publicBaseUrl ?? process.env.STORAGE_PUBLIC_URL ?? "http://localhost:4000";
    mkdirSync(this.rootDir, { recursive: true });
  }

  private fullPath(storageKey: string): string {
    const safe = storageKey.replace(/\.\.\//g, "").replace(/^\//, "");
    return join(this.rootDir, safe);
  }

  async presignUpload(storageKey: string): Promise<string> {
    const fullPath = this.fullPath(storageKey);
    mkdirSync(dirname(fullPath), { recursive: true });
    // For local dev, we return a PUT URL to our own upload endpoint
    return `${this.publicBaseUrl}/storage/upload/${encodeURIComponent(storageKey)}`;
  }

  async presignDownload(storageKey: string): Promise<string> {
    return `${this.publicBaseUrl}/storage/download/${encodeURIComponent(storageKey)}`;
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
