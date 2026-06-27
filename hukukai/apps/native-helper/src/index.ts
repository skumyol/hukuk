import type { NativeHelperCapability } from "@hukukai/contracts";

const capabilities: NativeHelperCapability[] = [
  "uyap.portalAssist",
  "signature.handoff",
  "localFiles.pickAndHash",
  "ocr.localExtract",
  "ai.localDrafting",
];

console.log(
  JSON.stringify(
    {
      service: "hukukai-native-helper",
      status: "ready",
      capabilities,
    },
    null,
    2,
  ),
);
