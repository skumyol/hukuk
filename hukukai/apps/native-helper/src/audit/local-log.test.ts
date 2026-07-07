import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LocalAuditLog, readLocalAuditLog, verifyLocalAuditLog } from "./local-log";

const tempDirs: string[] = [];
const fixedNow = () => new Date("2026-07-07T12:00:00.000Z");

async function tempLogPath() {
  const dir = await mkdtemp(join(tmpdir(), "hukukai-helper-audit-"));
  tempDirs.push(dir);
  return join(dir, "helper-audit.jsonl");
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })));
});

describe("local tamper-evident audit log", () => {
  test("appends hash-chained JSONL entries and redacts sensitive fields", async () => {
    const path = await tempLogPath();
    const log = new LocalAuditLog(path, fixedNow);

    await log.append("bridge.command_received", {
      id: "cmd-1",
      sessionKey: "session-secret",
      params: { confirmationProof: "proof-secret", visible: "kept" },
    });
    await log.append("bridge.event_sent", {
      id: "cmd-1",
      event: { type: "ack" },
    });

    const entries = await readLocalAuditLog(path);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      sequence: 1,
      previousHash: "0".repeat(64),
      payload: {
        sessionKey: "[redacted]",
        params: { confirmationProof: "[redacted]", visible: "kept" },
      },
    });
    expect(entries[1]?.previousHash).toBe(entries[0]?.hash);
    expect(await verifyLocalAuditLog(path)).toMatchObject({ ok: true });
  });

  test("detects tampered entry payloads", async () => {
    const path = await tempLogPath();
    const log = new LocalAuditLog(path, fixedNow);
    await log.append("update.staged", { targetVersion: "0.4.0" });

    const raw = await readFile(path, "utf8");
    await writeFile(path, raw.replace("0.4.0", "9.9.9"));

    const verification = await verifyLocalAuditLog(path);
    expect(verification).toMatchObject({
      ok: false,
      reason: "Entry hash mismatch",
      sequence: 1,
    });
  });

  test("detects deleted middle entries through sequence and previous-hash checks", async () => {
    const path = await tempLogPath();
    const log = new LocalAuditLog(path, fixedNow);
    await log.append("bridge.command_received", { id: "cmd-1" });
    await log.append("bridge.event_sent", { id: "cmd-1", type: "ack" });
    await log.append("bridge.event_sent", { id: "cmd-1", type: "result" });

    const entries = await readLocalAuditLog(path);
    await writeFile(path, `${JSON.stringify(entries[0])}\n${JSON.stringify(entries[2])}\n`);

    const verification = await verifyLocalAuditLog(path);
    expect(verification).toMatchObject({
      ok: false,
      reason: "Sequence gap or reorder detected",
      sequence: 3,
    });
  });

  test("serializes concurrent appends without losing the hash chain", async () => {
    const path = await tempLogPath();
    const log = new LocalAuditLog(path, fixedNow);

    await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        log.append("bridge.event_sent", { commandId: `cmd-${index}` }),
      ),
    );

    const verification = await verifyLocalAuditLog(path);
    expect(verification).toMatchObject({ ok: true });
    if (verification.ok) expect(verification.entries).toHaveLength(10);
  });
});
