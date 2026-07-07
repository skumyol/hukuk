import { sql } from "drizzle-orm";
import { db } from "../../db";

// SPEC-007 §7 (D20) — Health check readiness probe
// health.ping = liveness (static, always 200 if process is up)
// health.check = readiness (probes DB, Kratos, queue reachability)

const KRATOS_ADMIN_URL = process.env.KRATOS_ADMIN_URL ?? "http://localhost:4434";

export type ComponentStatus = "ok" | "degraded" | "down";

export type HealthComponent = {
  status: ComponentStatus;
  latencyMs?: number;
  detail?: string;
};

export type HealthStatus = {
  status: ComponentStatus;
  service: string;
  timestamp: string;
  components: {
    database: HealthComponent;
    kratos: HealthComponent;
    queue: HealthComponent;
  };
  modules: unknown[];
  workers: unknown[];
};

async function probeDb(): Promise<HealthComponent> {
  const start = Date.now();
  try {
    await db.execute(sql`select 1`);
    return { status: "ok", latencyMs: Date.now() - start };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : "DB connection failed",
    };
  }
}

async function probeKratos(): Promise<HealthComponent> {
  const start = Date.now();
  try {
    const res = await fetch(`${KRATOS_ADMIN_URL}/admin/health/alive`, {
      signal: AbortSignal.timeout(3000),
    });
    if (res.ok) {
      return { status: "ok", latencyMs: Date.now() - start };
    }
    return {
      status: "degraded",
      latencyMs: Date.now() - start,
      detail: `Kratos returned ${res.status}`,
    };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : "Kratos unreachable",
    };
  }
}

async function probeQueue(): Promise<HealthComponent> {
  const start = Date.now();
  try {
    const result = await db.execute(sql`
      select count(*) as pending_count
      from graphile_worker.jobs
      where locked_at is null
    `);
    const rows = result as unknown as Array<{ pending_count: number }>;
    const pending = Number(rows[0]?.pending_count ?? 0);
    return {
      status: "ok",
      latencyMs: Date.now() - start,
      detail: `${pending} pending job(s)`,
    };
  } catch (err) {
    return {
      status: "down",
      latencyMs: Date.now() - start,
      detail: err instanceof Error ? err.message : "Queue table unreachable",
    };
  }
}

function aggregateStatus(components: HealthComponent[]): ComponentStatus {
  if (components.some((c) => c.status === "down")) return "down";
  if (components.some((c) => c.status === "degraded")) return "degraded";
  return "ok";
}

export async function getHealthStatus(
  modules: unknown[],
  workers: unknown[],
): Promise<HealthStatus> {
  const [database, kratos, queue] = await Promise.all([
    probeDb(),
    probeKratos(),
    probeQueue(),
  ]);

  const components = { database, kratos, queue };

  return {
    status: aggregateStatus(Object.values(components)),
    service: "hukukai-api",
    timestamp: new Date().toISOString(),
    components,
    modules,
    workers,
  };
}

export function healthStatusToHttpStatus(status: ComponentStatus): number {
  if (status === "ok") return 200;
  if (status === "degraded") return 200;
  return 503;
}
