import { describe, expect, test } from "bun:test";
import { PassThrough } from "node:stream";
import type {
  ExtensionMessageEnvelope,
  HelperResponse,
  HelperResponseEnvelope,
} from "@hukukai/contracts";
import {
  createDefaultHandler,
  createNativeMessagingHost,
  type MessageHandler,
  readMessage,
  writeMessage,
} from "./native-messaging";

function frameMessage(envelope: ExtensionMessageEnvelope): Buffer {
  const body = Buffer.from(JSON.stringify(envelope), "utf8");
  const header = Buffer.alloc(4);
  header.writeUInt32LE(body.length, 0);
  return Buffer.concat([header, body]);
}

describe("native messaging protocol", () => {
  test("readMessage parses a framed message", async () => {
    const input = new PassThrough();
    const envelope: ExtensionMessageEnvelope = {
      id: "test-1",
      message: { kind: "ping" },
    };
    input.write(frameMessage(envelope));
    input.end();

    const result = await readMessage(input);
    expect(result).not.toBeNull();
    expect(result?.id).toBe("test-1");
    expect(result?.message.kind).toBe("ping");
  });

  test("readMessage returns null on empty stream", async () => {
    const input = new PassThrough();
    input.end();

    const result = await readMessage(input);
    expect(result).toBeNull();
  });

  test("writeMessage writes a framed response", () => {
    const output = new PassThrough();
    const envelope: HelperResponseEnvelope = {
      id: "test-1",
      response: { kind: "pong" },
    };

    writeMessage(output, envelope);

    // Read all buffered chunks — Bun 1.4 may split across multiple read() calls
    const chunks: Buffer[] = [];
    let chunk: Buffer | null;
    // biome-ignore lint/suspicious/noAssignInExpressions: standard stream drain loop
    while ((chunk = output.read()) !== null) {
      chunks.push(chunk);
    }
    const written = Buffer.concat(chunks);
    expect(written.length).toBeGreaterThan(0);
    const length = written.readUInt32LE(0);
    const body = written.subarray(4, 4 + length).toString("utf8");
    const parsed = JSON.parse(body) as HelperResponseEnvelope;
    expect(parsed.id).toBe("test-1");
    expect(parsed.response.kind).toBe("pong");
  });

  test("host processes ping and responds with pong", async () => {
    const input = new PassThrough();
    const output = new PassThrough();

    const handler: MessageHandler = async (msg) => {
      if (msg.kind === "ping") return { kind: "pong" } satisfies HelperResponse;
      return { kind: "error", code: "UNKNOWN", reason: "unknown message" } satisfies HelperResponse;
    };

    const host = createNativeMessagingHost({ input, output, handler });
    const hostPromise = host.start();

    const envelope: ExtensionMessageEnvelope = {
      id: "ping-1",
      message: { kind: "ping" },
    };
    input.write(frameMessage(envelope));
    input.end();

    await hostPromise;

    // Read all buffered chunks — Bun 1.4 may split across multiple read() calls
    const chunks: Buffer[] = [];
    let chunk: Buffer | null;
    // biome-ignore lint/suspicious/noAssignInExpressions: standard stream drain loop
    while ((chunk = output.read()) !== null) {
      chunks.push(chunk);
    }
    const written = Buffer.concat(chunks);
    expect(written.length).toBeGreaterThan(0);
    const length = written.readUInt32LE(0);
    const body = written.subarray(4, 4 + length).toString("utf8");
    const response = JSON.parse(body) as HelperResponseEnvelope;
    expect(response.id).toBe("ping-1");
    expect(response.response.kind).toBe("pong");
  });

  test("createDefaultHandler handles detect_session", async () => {
    const handler = createDefaultHandler(
      async () => ({ ok: true, data: {} }),
      async () => ({ ok: true, data: {} }),
      async () => ({ active: true, pageType: "case_detail" }),
    );

    const response = await handler({ kind: "detect_session" });
    expect(response.kind).toBe("session_status");
    if (response.kind === "session_status") {
      expect(response.active).toBe(true);
      expect(response.pageType).toBe("case_detail");
    }
  });

  test("createDefaultHandler handles get_snapshot", async () => {
    const handler = createDefaultHandler(
      async () => ({ ok: true, data: {} }),
      async () => ({ ok: true, data: {} }),
      async () => ({ active: true, pageType: "case_detail" }),
    );

    const response = await handler({ kind: "get_snapshot", pageType: "case_detail" });
    expect(response.kind).toBe("snapshot");
    if (response.kind === "snapshot") {
      expect(response.snapshot.pageType).toBe("case_detail");
      expect(response.snapshot.source).toBe("UYAP");
    }
  });

  test("createDefaultHandler sends provided extension snapshot to onSnapshot", async () => {
    let receivedPageType: string | undefined;
    const handler = createDefaultHandler(
      async (snapshot) => {
        receivedPageType = snapshot.pageType;
        return { ok: true, data: { accepted: true } };
      },
      async () => ({ ok: true, data: {} }),
      async () => ({ active: true, pageType: "case_detail" }),
    );

    const response = await handler({
      kind: "get_snapshot",
      pageType: "case_detail",
      snapshot: {
        source: "UYAP",
        pageType: "case_detail",
        url: "https://avukat.uyap.gov.tr/dosya/detay/2024/123",
        capturedAt: "2026-07-07T12:00:00.000Z",
        visibleTextBlocks: [{ label: "Esas No", value: "2024/123 E." }],
        tables: [],
      },
    });

    expect(response).toMatchObject({
      kind: "action_result",
      result: { ok: true, data: { accepted: true } },
    });
    expect(receivedPageType).toBe("case_detail");
  });
});
