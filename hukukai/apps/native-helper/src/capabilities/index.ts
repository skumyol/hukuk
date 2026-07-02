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
  status: "stub",
  reason:
    "SPEC-003 pairing, Origin/Host validation, sessionKey, and command execution are not implemented yet.",
} as const;
