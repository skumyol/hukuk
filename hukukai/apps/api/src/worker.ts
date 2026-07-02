import { run } from "graphile-worker";
import { buildTaskList, reapStuckJobs, sweepOutbox } from "./queue";

const connectionString =
  process.env.DATABASE_URL ?? "postgres://hukukai_app:hukukai_dev_pw@localhost:5432/hukukai";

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
}

main().catch((err) => {
  console.error("[worker] fatal:", err);
  process.exit(1);
});
