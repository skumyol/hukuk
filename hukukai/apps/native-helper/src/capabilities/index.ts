import type { NativeHelperCapability } from "@hukukai/contracts";

export const helperCapabilities: NativeHelperCapability[] = [
  "uyap.portalAssist",
  "uyap.documentSend",
  "uets.ingest",
  "signature.handoff",
  "localFiles.pickAndHash",
  "ocr.localExtract",
  "ai.localDrafting",
];

export const helperCapabilityStatus = {
  status: "unpaired",
  reason:
    "SPEC-003 bridge server, pairing handshake, and security checks are implemented. Command handlers are stubs.",
} as const;
