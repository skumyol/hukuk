import type { NativeHelperCapability } from "@hukukai/contracts";

// Advertise only command families with real handlers in this build.
// Other SPEC-003 capabilities stay in the contract, but are not negotiated until implemented.
export const helperCapabilities: NativeHelperCapability[] = [
  "uyap.portalAssist",
  "uyap.documentSend",
  "uets.ingest",
];

export const helperCapabilityStatus = {
  status: "unpaired",
  reason:
    "SPEC-003 bridge server, pairing handshake, and security checks are implemented. UYAP/UETS handlers are safe portal-assist stubs.",
} as const;
