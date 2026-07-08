"use client";

import type {
  BridgeEvent,
  HelperInfoResponse,
  NativeHelperCapability,
  PairingTokenResponse,
} from "@hukukai/contracts";
import { useCallback, useEffect, useRef, useState } from "react";
import { requestApi } from "./api-client-client";

// SPEC-003 §6 — Helper discovery via HTTP probe (browser cannot read ~/.hukukai/helper.json)
const PORT_RANGE_START = 51900;
const PORT_RANGE_END = 51909;
const DISCOVERY_TIMEOUT_MS = 300;

export type HelperConnectionState =
  | "discovering"
  | "not_found"
  | "found"
  | "pairing"
  | "paired"
  | "pair_failed"
  | "disconnected";

export type HelperInfo = HelperInfoResponse & { port: number };

export async function discoverHelper(): Promise<HelperInfo | null> {
  for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), DISCOVERY_TIMEOUT_MS);
      const resp = await fetch(`http://127.0.0.1:${port}/bridge/info`, {
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const body = await resp.json();
        return { ...body, port };
      }
    } catch {
      // Port not responding, try next
    }
  }
  return null;
}

export type BridgeClient = {
  sessionKey: string;
  capabilities: NativeHelperCapability[];
  helperVersion: string;
  sendCommand: (command: {
    id: string;
    jobId?: string;
    name: string;
    params: Record<string, unknown>;
  }) => void;
  onEvent: (handler: (event: BridgeEvent) => void) => void;
  close: () => void;
};

export async function pairWithHelper(
  port: number,
  token: string,
  webAppVersion: string,
): Promise<BridgeClient> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/bridge`);
    const eventHandlers: ((event: BridgeEvent) => void)[] = [];

    ws.addEventListener("open", () => {
      ws.send(JSON.stringify({ type: "pair", token, webAppVersion }));
    });

    ws.addEventListener("message", (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "paired") {
          const client: BridgeClient = {
            sessionKey: data.sessionKey,
            capabilities: data.capabilities,
            helperVersion: data.helperVersion,
            sendCommand: (command) => {
              ws.send(
                JSON.stringify({
                  type: "command",
                  sessionKey: data.sessionKey,
                  ...command,
                }),
              );
            },
            onEvent: (handler) => {
              eventHandlers.push(handler);
            },
            close: () => ws.close(),
          };
          ws.addEventListener("message", (ev) => {
            try {
              const msg = JSON.parse(ev.data);
              if (msg.type !== "paired") {
                for (const handler of eventHandlers) {
                  handler(msg as BridgeEvent);
                }
              }
            } catch {
              // ignore parse errors
            }
          });
          resolve(client);
        } else if (data.type === "error") {
          reject(new Error(data.reason ?? "Pairing rejected"));
        }
      } catch {
        // ignore parse errors
      }
    });

    ws.addEventListener("error", () => {
      reject(new Error("WebSocket connection failed"));
    });

    ws.addEventListener("close", (event) => {
      if (event.code === 4001) {
        reject(new Error("Pairing rejected by helper"));
      }
    });
  });
}

export async function requestPairingToken(): Promise<PairingTokenResponse | null> {
  const result = await requestApi<PairingTokenResponse>("/api/helper.pairingToken", {
    method: "POST",
    permission: "helper:write",
  });
  if ("kind" in result) return null;
  return result;
}

export function useHelperDiscovery() {
  const [state, setState] = useState<HelperConnectionState>("discovering");
  const [info, setInfo] = useState<HelperInfo | null>(null);
  const [client, setClient] = useState<BridgeClient | null>(null);

  const discover = useCallback(async () => {
    setState("discovering");
    const found = await discoverHelper();
    if (found) {
      setInfo(found);
      setState("found");
    } else {
      setInfo(null);
      setState("not_found");
    }
  }, []);

  useEffect(() => {
    discover();
  }, [discover]);

  const pair = useCallback(async () => {
    if (!info) return;
    setState("pairing");
    try {
      const tokenResult = await requestPairingToken();
      if (!tokenResult) {
        setState("pair_failed");
        return;
      }
      const bridgeClient = await pairWithHelper(
        info.port,
        tokenResult.token,
        "1.0.0",
      );
      setClient(bridgeClient);
      setState("paired");
    } catch {
      setState("pair_failed");
    }
  }, [info]);

  const disconnect = useCallback(() => {
    client?.close();
    setClient(null);
    setState("found");
  }, [client]);

  return { state, info, client, pair, disconnect, rediscover: discover };
}
