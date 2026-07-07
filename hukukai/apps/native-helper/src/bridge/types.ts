import type { BridgeCommand, BridgeEvent, NativeHelperCapability } from "@hukukai/contracts";

// SPEC-003 §7 — Bridge types used by the helper

export type Session = {
  sessionKey: string;
  capabilities: NativeHelperCapability[];
  helperVersion: string;
  createdAt: number;
  lastSeenAt: number;
};

export type CommandHandler = (
  command: BridgeCommand,
  sendEvent: (event: BridgeEvent) => void,
) => Promise<void>;

export type PairingResult = {
  success: boolean;
  sessionKey?: string;
  capabilities?: NativeHelperCapability[];
  error?: string;
};
