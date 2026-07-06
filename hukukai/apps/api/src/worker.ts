import { run } from "graphile-worker";
import { makeWorkerUtils } from "graphile-worker";
import { buildTaskList, reapStuckJobs, sweepOutbox } from "./queue";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

const HOLIDAY_SYNC_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

async function main() {
  console.log("[worker] starting Graphile Worker…");

  const runner = await run({
    connectionString,
    concurrency: 5,
    pollInterval: 1000,
    noHandleSignals: false,
    taskList: buildTaskList(),
  });

  console.log("[worker] running with concurrency=5");

  // SPEC-013 §3.3 — Trigger holiday sync on startup and weekly
  const workerUtils = await makeWorkerUtils({ connectionString });
  await workerUtils.migrate();
  await workerUtils.addJob("holiday_sync", {});
  console.log("[worker] enqueued initial holiday_sync job");

  const holidaySyncInterval = setInterval(async () => {
    try {
      await workerUtils.addJob("holiday_sync", {});
      console.log("[worker] enqueued scheduled holiday_sync job");
    } catch (err) {
      console.error("[worker] holiday_sync enqueue error:", err);
    }
  }, HOLIDAY_SYNC_INTERVAL_MS);

  // SPEC-008 §7/§10.4 — Background sweeper + reaper (every 60s)
  const maintenanceInterval = setInterval(async () => {
    try {
      await reapStuckJobs();
      await sweepOutbox();
    } catch (err) {
      console.error("[worker] maintenance error:", err);
    }
  }, 60_000);

  await runner.promise;

  clearInterval(maintenanceInterval);
  clearInterval(holidaySyncInterval);
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
