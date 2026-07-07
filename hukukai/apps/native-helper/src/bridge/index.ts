import { securitySelfCheck } from "./security";

export const bridgeSecurityRequirements = {
  bindHost: "127.0.0.1",
  pairingTokenTtlSeconds: 60,
  requiresOriginAllowlist: true,
  requiresLoopbackHostValidation: true,
  requiresSessionKeyPerMessage: true,
  rejectsTokenReplay: true,
  spec: "SPEC-003",
  status: "wip" as const,
} as const;

export { startBridgeServer, buildInfoResponse, getHelperStatus } from "./server";
export { securitySelfCheck };
