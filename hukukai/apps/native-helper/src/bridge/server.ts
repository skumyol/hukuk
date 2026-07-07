import type {
  BridgeCommand,
  BridgeEvent,
  NativeHelperCapability,
} from "@hukukai/contracts";
import { bridgeCommandSchema, bridgePairMessageSchema } from "@hukukai/contracts";
import { helperCapabilities } from "../capabilities";
import { getRuntimeLocalAuditLog } from "../audit/runtime";
import { isHostLoopback, isOriginAllowed, securitySelfCheck } from "./security";
import { performPairing, createSession, HELPER_VERSION } from "./pairing";
import { addSession, getSession, removeSession, validateCommand } from "./session";
import { executeCommand } from "../commands";

// SPEC-003 §3 — Loopback bridge server
// Bun WebSocket server on 127.0.0.1 only.

const PORT_RANGE_START = 51900;
const PORT_RANGE_END = 51909;
const PROTOCOL_VERSION = "1";

type WsData = {
  sessionKey?: string;
  capabilities?: NativeHelperCapability[];
};

function getHelperStatus(): "stub" | "unpaired" | "ready" {
  const checks = securitySelfCheck();
  if (!checks.allPassed) return "stub";
  return "unpaired";
}

function buildInfoResponse() {
  return {
    version: HELPER_VERSION,
    protocolVersion: PROTOCOL_VERSION,
    status: getHelperStatus(),
    capabilities: helperCapabilities,
  };
}

export async function startBridgeServer(): Promise<number> {
  for (let port = PORT_RANGE_START; port <= PORT_RANGE_END; port++) {
    try {
      const server = Bun.serve({
        port,
        hostname: "127.0.0.1",
        fetch(req, server) {
          const url = new URL(req.url);
          const path = url.pathname;

          if (path === "/bridge/info") {
            return Response.json(buildInfoResponse());
          }

          if (path === "/bridge") {
            const origin = req.headers.get("origin");
            const host = req.headers.get("host");

            if (!isOriginAllowed(origin)) {
              return new Response("Forbidden: origin not allowed", { status: 403 });
            }
            if (!isHostLoopback(host)) {
              return new Response("Forbidden: host not loopback", { status: 403 });
            }

            const upgraded = server.upgrade(req, { data: {} as WsData } as never);
            if (upgraded) return undefined;
            return new Response("WebSocket upgrade failed", { status: 500 });
          }

          return new Response("Not found", { status: 404 });
        },
        websocket: {
          open() {
            // Connection opened, waiting for pair message
          },
          async message(ws, message) {
            const data = message.toString();
            let parsed: unknown;
            try {
              parsed = JSON.parse(data);
            } catch {
              ws.send(
                JSON.stringify({
                  type: "error",
                  code: "INVALID_JSON",
                  reason: "Malformed JSON",
                  retryable: false,
                }),
              );
              return;
            }

            const pairResult = bridgePairMessageSchema.safeParse(parsed);
            if (pairResult.success) {
              await handlePairMessage(ws, pairResult.data.token);
              return;
            }

            const cmdResult = bridgeCommandSchema.safeParse(parsed);
            if (cmdResult.success) {
              await handleCommandMessage(ws, cmdResult.data);
              return;
            }

            ws.send(
              JSON.stringify({
                type: "error",
                code: "INVALID_MESSAGE",
                reason: "Message is neither a valid pair nor command message",
                retryable: false,
              }),
            );
          },
          close(ws) {
            const data = ws.data as unknown as WsData;
            if (data.sessionKey) {
              removeSession(data.sessionKey);
            }
          },
        },
      });

      const boundPort = server.port ?? port;
      console.log(`[bridge] listening on http://127.0.0.1:${boundPort}`);
      console.log(`[bridge] info: http://127.0.0.1:${boundPort}/bridge/info`);
      console.log(`[bridge] ws:   ws://127.0.0.1:${boundPort}/bridge`);
      return boundPort;
    } catch {
      continue;
    }
  }
  throw new Error(`No free port in range ${PORT_RANGE_START}-${PORT_RANGE_END}`);
}

type BunWs = Parameters<
  NonNullable<Parameters<typeof Bun.serve>[0]["websocket"]>["message"]
>[0];

async function handlePairMessage(ws: BunWs, token: string): Promise<void> {
  const result = await performPairing(token, helperCapabilities);
  const auditLog = getRuntimeLocalAuditLog();

  if (!result.success || !result.sessionKey || !result.capabilities) {
    await auditLog?.append("bridge.command_rejected", {
      name: "pair",
      reason: result.error ?? "PAIR_REJECTED",
      token,
    });
    ws.send(
      JSON.stringify({
        type: "error",
        code: result.error ?? "PAIR_REJECTED",
        reason: "Pairing rejected",
        retryable: false,
      }),
    );
    ws.close(4001, "Pairing rejected");
    return;
  }

  const session = createSession(result.sessionKey, result.capabilities);
  addSession(session);

  const data = ws.data as WsData;
  data.sessionKey = result.sessionKey;
  data.capabilities = result.capabilities;

  await auditLog?.append("bridge.paired", {
    sessionKey: result.sessionKey,
    capabilities: result.capabilities,
    helperVersion: HELPER_VERSION,
  });

  ws.send(
    JSON.stringify({
      type: "paired",
      sessionKey: result.sessionKey,
      capabilities: result.capabilities,
      helperVersion: HELPER_VERSION,
    }),
  );
}

async function handleCommandMessage(ws: BunWs, command: BridgeCommand): Promise<void> {
  const data = ws.data as WsData;
  const auditLog = getRuntimeLocalAuditLog();

  if (!data.sessionKey) {
    await auditLog?.append("bridge.command_rejected", {
      id: command.id,
      name: command.name,
      jobId: command.jobId,
      reason: "NOT_PAIRED",
      sessionKey: command.sessionKey,
    });
    ws.send(
      JSON.stringify({
        type: "error",
        id: command.id,
        code: "NOT_PAIRED",
        reason: "Session not paired",
        retryable: false,
      }),
    );
    return;
  }

  if (command.sessionKey !== data.sessionKey) {
    await auditLog?.append("bridge.command_rejected", {
      id: command.id,
      name: command.name,
      jobId: command.jobId,
      reason: "SESSION_KEY_MISMATCH",
      sessionKey: command.sessionKey,
    });
    ws.send(
      JSON.stringify({
        type: "error",
        id: command.id,
        code: "SESSION_KEY_MISMATCH",
        reason: "sessionKey does not match paired session",
        retryable: false,
      }),
    );
    return;
  }

  const session = getSession(command.sessionKey);
  if (!session) {
    await auditLog?.append("bridge.command_rejected", {
      id: command.id,
      name: command.name,
      jobId: command.jobId,
      reason: "SESSION_EXPIRED",
      sessionKey: command.sessionKey,
    });
    ws.send(
      JSON.stringify({
        type: "error",
        id: command.id,
        code: "SESSION_EXPIRED",
        reason: "Session has expired",
        retryable: false,
      }),
    );
    removeSession(command.sessionKey);
    ws.close(4002, "Session expired");
    return;
  }

  const validation = validateCommand(command.sessionKey, command, data.capabilities ?? []);
  if (!validation.valid) {
    await auditLog?.append("bridge.command_rejected", {
      id: command.id,
      name: command.name,
      jobId: command.jobId,
      reason: validation.reason ?? "VALIDATION_FAILED",
      sessionKey: command.sessionKey,
    });
    ws.send(
      JSON.stringify({
        type: "error",
        id: command.id,
        jobId: command.jobId,
        code: validation.reason ?? "VALIDATION_FAILED",
        reason: `Command rejected: ${validation.reason}`,
        retryable: false,
      }),
    );
    return;
  }

  const sendEvent = (event: BridgeEvent) => {
    ws.send(JSON.stringify(event));
  };

  await executeCommand(command, sendEvent, { auditLog: auditLog ?? undefined });
}

export { buildInfoResponse, getHelperStatus };
