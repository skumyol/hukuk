import { mockDashboard } from "@hukukai/contracts";

const port = Number(process.env.PORT ?? 4000);

Bun.serve({
  port,
  routes: {
    "/health": () =>
      Response.json({
        status: "ok",
        service: "hukukai-api",
        architecture: "web-first-practice-erp",
      }),
    "/dashboard": () => Response.json(mockDashboard),
  },
});

console.log(`HukukAI API listening on http://localhost:${port}`);
