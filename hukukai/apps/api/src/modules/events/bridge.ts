import type { WebEvent } from "@hukukai/contracts";
import postgres from "postgres";
import { eventHub } from "./hub";

// SPEC-010 Part B §B3 — Postgres LISTEN/NOTIFY bridge
// The worker process NOTIFYs on job status changes; the API process LISTENs
// and fans out to connected SSE clients. Fire-and-forget is acceptable because
// events are hints — the client refetches via normal APIs on reconnect.

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

type NotifyPayload = {
  tenantId: string;
  userId?: string;
  event: WebEvent;
};

let unlisten: (() => Promise<void>) | null = null;
let listenClient: postgres.Sql | null = null;

export async function startNotifyListener(): Promise<void> {
  if (unlisten) return;

  listenClient = postgres(connectionString, { max: 1, prepare: false });

  const result = await listenClient.listen("hukukai_events", (payload: string) => {
    try {
      const data = JSON.parse(payload) as NotifyPayload;
      if (data.userId) {
        eventHub.publish(data.tenantId, data.userId, data.event);
      } else {
        eventHub.publishTenant(data.tenantId, data.event);
      }
    } catch {
      // Ignore malformed payloads
    }
  });

  unlisten = result.unlisten;
  console.log("[events] LISTEN/NOTIFY bridge started on channel hukukai_events");
}

export async function stopNotifyListener(): Promise<void> {
  if (unlisten) {
    await unlisten();
    unlisten = null;
  }
  if (listenClient) {
    await listenClient.end();
    listenClient = null;
  }
}

// Called from the worker process to NOTIFY the API process
export async function notifyEvent(
  sql: postgres.Sql,
  tenantId: string,
  userId: string | undefined,
  event: WebEvent,
): Promise<void> {
  const payload = JSON.stringify({ tenantId, userId, event });
  await sql`SELECT pg_notify('hukukai_events', ${payload})`;
}
