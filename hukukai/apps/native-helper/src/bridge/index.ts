export const bridgeSecurityRequirements = {
  bindHost: "127.0.0.1",
  pairingTokenTtlSeconds: 60,
  requiresOriginAllowlist: true,
  requiresLoopbackHostValidation: true,
  requiresSessionKeyPerMessage: true,
  rejectsTokenReplay: true,
  spec: "SPEC-003",
  status: "scaffold",
} as const;
