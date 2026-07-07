import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { LocalAuditLog } from "../audit/local-log";
import {
  selectCompatibleUpdate,
  type HelperUpdateChannel,
  type HelperUpdateArtifact,
  type HelperUpdateManifest,
} from "./manifest";
import {
  readHelperUpdateState,
  stageHelperUpdate,
  type HelperUpdateState,
} from "./workflow";
import type { HelperUpdatePlatform } from "./config";

export type UpdateCheckResult = {
  checkedAt: string;
  hasUpdate: boolean;
  version?: string;
  state: HelperUpdateState;
};

export type UpdateCheckerConfig = {
  manifestUrl: string;
  publicKeyPem: string;
  currentVersion: string;
  webVersion: string;
  channel: HelperUpdateChannel;
  platform: HelperUpdatePlatform;
  updateDir: string;
  fetchImpl?: typeof fetch;
  fetchArtifact?: (artifact: HelperUpdateArtifact) => Promise<Uint8Array>;
  auditLog?: LocalAuditLog;
  now?: () => Date;
};

export async function fetchManifest(
  url: string,
  fetchImpl: typeof fetch = fetch,
): Promise<HelperUpdateManifest> {
  const resp = await fetchImpl(url);
  if (!resp.ok) {
    throw new Error(`Failed to fetch manifest: ${resp.status} ${resp.statusText}`);
  }
  const body = (await resp.json()) as HelperUpdateManifest;
  if (body.schemaVersion !== 1) {
    throw new Error(`Unsupported manifest schemaVersion: ${body.schemaVersion}`);
  }
  return body;
}

export async function checkAndStageUpdate(
  config: UpdateCheckerConfig,
): Promise<UpdateCheckResult> {
  const now = config.now ?? (() => new Date());
  const fetchImpl = config.fetchImpl ?? fetch;
  const checkedAt = now().toISOString();

  let manifest: HelperUpdateManifest;
  try {
    manifest = await fetchManifest(config.manifestUrl, fetchImpl);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    await config.auditLog?.append("update.check_failed", {
      manifestUrl: config.manifestUrl,
      reason,
    });
    const existingState = await readHelperUpdateState(config.updateDir);
    const state: HelperUpdateState = existingState ?? {
      status: "idle",
      currentVersion: config.currentVersion,
      channel: config.channel,
      platform: config.platform,
      updatedAt: checkedAt,
    };
    return { checkedAt, hasUpdate: false, state };
  }

  const selected = selectCompatibleUpdate({
    manifest,
    currentVersion: config.currentVersion,
    webVersion: config.webVersion,
    channel: config.channel,
    platform: config.platform,
    publicKeyPem: config.publicKeyPem,
  });

  if (!selected) {
    await config.auditLog?.append("update.check_no_update", {
      manifestUrl: config.manifestUrl,
      manifestVersion: manifest.version,
      currentVersion: config.currentVersion,
    });
    const existingState = await readHelperUpdateState(config.updateDir);
    const state: HelperUpdateState = existingState ?? {
      status: "idle",
      currentVersion: config.currentVersion,
      channel: config.channel,
      platform: config.platform,
      updatedAt: checkedAt,
    };
    return { checkedAt, hasUpdate: false, state };
  }

  const fetchArtifact =
    config.fetchArtifact ?? ((artifact: HelperUpdateArtifact) => defaultFetchArtifact(artifact, fetchImpl));

  const state = await stageHelperUpdate({
    updateDir: config.updateDir,
    manifest,
    currentVersion: config.currentVersion,
    webVersion: config.webVersion,
    channel: config.channel,
    platform: config.platform,
    publicKeyPem: config.publicKeyPem,
    fetchArtifact,
    auditLog: config.auditLog,
    now: config.now,
  });

  return {
    checkedAt,
    hasUpdate: state.status === "staged",
    version: selected.version,
    state,
  };
}

async function defaultFetchArtifact(
  artifact: HelperUpdateArtifact,
  fetchImpl: typeof fetch,
): Promise<Uint8Array> {
  const resp = await fetchImpl(artifact.url);
  if (!resp.ok) {
    throw new Error(`Failed to download artifact: ${resp.status} ${resp.statusText}`);
  }
  const arrayBuffer = await resp.arrayBuffer();
  return new Uint8Array(arrayBuffer);
}

export type UpdatePollerOptions = {
  intervalMs: number;
  config: UpdateCheckerConfig;
  onError?: (error: Error) => void;
  signal?: AbortSignal;
};

export function startUpdatePoller(options: UpdatePollerOptions): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const tick = async () => {
    if (stopped) return;
    try {
      await checkAndStageUpdate(options.config);
    } catch (error) {
      options.onError?.(error instanceof Error ? error : new Error(String(error)));
    }
    if (!stopped) {
      timer = setTimeout(tick, options.intervalMs);
    }
  };

  timer = setTimeout(tick, 0);

  const stop = () => {
    stopped = true;
    if (timer) clearTimeout(timer);
  };

  options.signal?.addEventListener("abort", stop);
  return stop;
}

export async function loadPublicKeyPem(path: string): Promise<string> {
  return (await readFile(path, "utf8")).trim();
}

export function resolveUpdateCheckerConfig(env: Record<string, string | undefined>): {
  manifestUrl: string | null;
  publicKeyPem: string | null;
  channel: HelperUpdateChannel;
  platform: HelperUpdatePlatform;
  updateDir: string;
} {
  const manifestUrl = env.HUKUKAI_HELPER_UPDATE_MANIFEST_URL ?? null;
  const publicKeyPath = env.HUKUKAI_HELPER_UPDATE_PUBLIC_KEY_PATH ?? null;
  const channel = (env.HUKUKAI_HELPER_UPDATE_CHANNEL ?? "stable") as HelperUpdateChannel;
  const platform = (env.HUKUKAI_HELPER_UPDATE_PLATFORM ?? detectPlatform()) as HelperUpdatePlatform;
  const updateDir = env.HUKUKAI_HELPER_UPDATE_DIR ?? join(".hukukai", "updates");

  let publicKeyPem: string | null = null;
  if (publicKeyPath) {
    // Synchronous-ish read for config resolution — actual load is async
    publicKeyPem = publicKeyPath;
  }

  return { manifestUrl, publicKeyPem, channel, platform, updateDir };
}

function detectPlatform(): string {
  const platform = process.platform;
  const arch = process.arch;
  if (platform === "darwin" && arch === "arm64") return "darwin-arm64";
  if (platform === "darwin" && arch === "x64") return "darwin-x64";
  if (platform === "win32" && arch === "x64") return "win32-x64";
  if (platform === "linux" && arch === "x64") return "linux-x64";
  return "linux-x64";
}
