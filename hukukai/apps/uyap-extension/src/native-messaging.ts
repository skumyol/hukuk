import type {
  ExtensionMessage,
  ExtensionMessageEnvelope,
  HelperResponse,
  HelperResponseEnvelope,
} from "@hukukai/contracts";

const NATIVE_HOST_NAME = "com.hukukai.helper";

export type NativeMessagingPort = {
  postMessage(message: ExtensionMessageEnvelope): void;
  onMessage(handler: (response: HelperResponseEnvelope) => void): void;
  onDisconnect(handler: (error?: string) => void): void;
  disconnect(): void;
};

export function connectToHelper(): NativeMessagingPort | null {
  if (typeof chrome === "undefined" || !chrome.runtime?.connectNative) {
    return null;
  }

  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST_NAME);
    const messageHandlers = new Set<(response: HelperResponseEnvelope) => void>();
    const disconnectHandlers = new Set<(error?: string) => void>();

    port.onMessage.addListener((msg: unknown) => {
      const response = msg as HelperResponseEnvelope;
      for (const handler of messageHandlers) handler(response);
    });

    port.onDisconnect.addListener(() => {
      const lastError = chrome.runtime.lastError?.message;
      for (const handler of disconnectHandlers) handler(lastError);
    });

    return {
      postMessage: (message: ExtensionMessageEnvelope) => port.postMessage(message),
      onMessage: (handler) => messageHandlers.add(handler),
      onDisconnect: (handler) => disconnectHandlers.add(handler),
      disconnect: () => port.disconnect(),
    };
  } catch {
    return null;
  }
}

export async function sendToHelper(
  message: ExtensionMessage,
  timeoutMs = 10000,
): Promise<HelperResponse> {
  const port = connectToHelper();
  if (!port) {
    return {
      kind: "error",
      code: "NATIVE_MESSAGING_UNAVAILABLE",
      reason: "Cannot connect to native helper",
    };
  }

  return new Promise((resolve) => {
    const id = crypto.randomUUID();
    const envelope: ExtensionMessageEnvelope = { id, message };

    const timer = setTimeout(() => {
      port.disconnect();
      resolve({ kind: "error", code: "TIMEOUT", reason: `No response within ${timeoutMs}ms` });
    }, timeoutMs);

    port.onMessage((response: HelperResponseEnvelope) => {
      if (response.id === id) {
        clearTimeout(timer);
        port.disconnect();
        resolve(response.response);
      }
    });

    port.onDisconnect((error) => {
      clearTimeout(timer);
      resolve({ kind: "error", code: "DISCONNECTED", reason: error ?? "Connection closed" });
    });

    port.postMessage(envelope);
  });
}
