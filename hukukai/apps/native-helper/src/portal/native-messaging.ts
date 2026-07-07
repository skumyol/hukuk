import type {
  ExtensionMessage,
  ExtensionMessageEnvelope,
  HelperResponse,
  HelperResponseEnvelope,
  UyapPageSnapshot,
  UyapPageType,
  UyapAdapterAction,
  UyapActionResult,
} from "@hukukai/contracts";
import type { LocalAuditLog } from "../audit/local-log";

// Chrome Native Messaging protocol: messages are framed with a 4-byte
// little-endian length prefix followed by UTF-8 JSON. The host reads
// from stdin and writes to stdout. stderr is for diagnostics only.

const MAX_MESSAGE_SIZE = 1024 * 1024; // 1 MB — Chrome's limit is ~1 MB

export type MessageHandler = (message: ExtensionMessage) => Promise<HelperResponse>;

export type NativeMessagingHost = {
  start(): Promise<void>;
  stop(): void;
};

export type NativeMessagingHostOptions = {
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
  handler: MessageHandler;
  auditLog?: LocalAuditLog;
};

export async function readMessage(
  input: NodeJS.ReadableStream,
): Promise<ExtensionMessageEnvelope | null> {
  const header = await readExact(input, 4);
  if (!header) return null;

  const length = header.readUInt32LE(0);
  if (length === 0 || length > MAX_MESSAGE_SIZE) return null;

  const body = await readExact(input, length);
  if (!body) return null;

  const text = body.toString("utf8");
  return JSON.parse(text) as ExtensionMessageEnvelope;
}

export function writeMessage(
  output: NodeJS.WritableStream,
  envelope: HelperResponseEnvelope,
): void {
  const text = JSON.stringify(envelope);
  const body = Buffer.from(text, "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  output.write(header);
  output.write(body);
}

export function createNativeMessagingHost(
  options: NativeMessagingHostOptions,
): NativeMessagingHost {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  let running = false;

  return {
    async start() {
      running = true;
      while (running) {
        let envelope: ExtensionMessageEnvelope | null;
        try {
          envelope = await readMessage(input);
        } catch {
          break;
        }
        if (!envelope) break;

        const { id, message } = envelope;

        let response: HelperResponse;
        try {
          response = await options.handler(message);
          await options.auditLog?.append("bridge.extension_message", {
            messageId: id,
            messageKind: message.kind,
            responseKind: response.kind,
          });
        } catch (error) {
          response = {
            kind: "error",
            code: "HANDLER_ERROR",
            reason: error instanceof Error ? error.message : String(error),
          };
        }

        writeMessage(output, { id, response });
      }
    },
    stop() {
      running = false;
    },
  };
}

export function createDefaultHandler(
  onSnapshot: (snapshot: UyapPageSnapshot) => Promise<UyapActionResult>,
  onAction: (action: UyapAdapterAction) => Promise<UyapActionResult>,
  onSessionDetect: () => Promise<{ active: boolean; pageType: UyapPageType }>,
): MessageHandler {
  return async (message: ExtensionMessage): Promise<HelperResponse> => {
    switch (message.kind) {
      case "ping":
        return { kind: "pong" };

      case "detect_session": {
        const result = await onSessionDetect();
        return { kind: "session_status", active: result.active, pageType: result.pageType };
      }

      case "get_snapshot": {
        if (message.snapshot) {
          const result = await onSnapshot(message.snapshot);
          return { kind: "action_result", result };
        }

        return {
          kind: "snapshot",
          snapshot: {
            source: "UYAP",
            pageType: message.pageType ?? "unknown",
            url: "",
            capturedAt: new Date().toISOString(),
            visibleTextBlocks: [],
            tables: [],
          },
        };
      }

      case "perform_action": {
        const result = await onAction(message.action);
        return { kind: "action_result", result };
      }
    }
  };
}

async function readExact(stream: NodeJS.ReadableStream, size: number): Promise<Buffer | null> {
  const readable = stream as NodeJS.ReadableStream & {
    read?(n: number): Buffer | null;
    resume?(): void;
    pause?(): void;
    destroyed?: boolean;
  };

  // If the stream supports read() (e.g. PassThrough), use pull-based reading
  if (typeof readable.read === "function") {
    const chunks: Buffer[] = [];
    let received = 0;

    while (received < size) {
      if (readable.destroyed) return null;

      const chunk = readable.read(size - received);
      if (chunk === null) {
        // Wait for more data
        const hasMore = await new Promise<boolean>((resolve) => {
          const onReadable = () => {
            readable.off?.("end", onEnd);
            resolve(true);
          };
          const onEnd = () => {
            readable.off?.("readable", onReadable);
            resolve(false);
          };
          readable.once("readable", onReadable);
          readable.once("end", onEnd);
        });
        if (!hasMore) {
          if (received > 0) return null;
          return null;
        }
        continue;
      }

      chunks.push(Buffer.from(chunk));
      received += chunk.length;
    }
    return Buffer.concat(chunks, received);
  }

  // Fallback: push-based reading for raw stdin
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;

    const onData = (chunk: Buffer) => {
      const remaining = size - received;
      if (chunk.length <= remaining) {
        chunks.push(chunk);
        received += chunk.length;
      } else {
        chunks.push(chunk.subarray(0, remaining));
        received = size;
      }

      if (received >= size) {
        stream.removeListener("data", onData);
        stream.removeListener("end", onEnd);
        stream.removeListener("error", onError);
        resolve(Buffer.concat(chunks, size));
      }
    };

    const onEnd = () => {
      stream.removeListener("data", onData);
      stream.removeListener("error", onError);
      resolve(null);
    };

    const onError = (err: Error) => {
      stream.removeListener("data", onData);
      stream.removeListener("end", onEnd);
      reject(err);
    };

    stream.on("data", onData);
    stream.on("end", onEnd);
    stream.on("error", onError);
  });
}
