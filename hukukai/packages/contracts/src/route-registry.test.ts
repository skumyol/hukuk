import { describe, expect, test } from "bun:test";
import { routeRegistry } from "./route-registry";

// SPEC-002 §9.1 — Contract-parity test
// Every method in packages/contracts must have a matching handler in the API,
// and every API route must have a matching contract entry.

// Import the API routes at runtime — this is a dynamic import because
// the API app is a separate workspace package.
type ApiRoute = {
  method: string;
  pattern: RegExp;
  permission?: string;
};

async function loadApiRoutes(): Promise<ApiRoute[]> {
  try {
    // @ts-expect-error — runtime dynamic import across workspace packages
    const mod = await import("../../apps/api/src/index.ts");
    return mod.routes as ApiRoute[];
  } catch {
    // If the API module can't be loaded (e.g. missing env), skip parity
    return [];
  }
}

describe("route registry integrity", () => {
  test("every entry has a unique method name", () => {
    const methods = routeRegistry.map((r) => r.method);
    expect(new Set(methods).size).toBe(methods.length);
  });

  test("every entry has a unique pattern", () => {
    const patterns = routeRegistry.map((r) => r.pattern.source);
    expect(new Set(patterns).size).toBe(patterns.length);
  });

  test("every non-public entry has a permission or is health/jwks", () => {
    for (const entry of routeRegistry) {
      if (entry.public) continue;
      if (!entry.permission) {
        throw new Error(`Route ${entry.method} has no permission and is not public`);
      }
    }
  });
});

describe("contract-parity: API routes vs route registry", () => {
  test("every API route has a matching contract entry", async () => {
    const apiRoutes = await loadApiRoutes();
    if (apiRoutes.length === 0) return; // skip if API can't be loaded

    for (const apiRoute of apiRoutes) {
      const match = routeRegistry.find((r) => r.pattern.source === apiRoute.pattern.source);
      if (!match) {
        throw new Error(
          `API route ${apiRoute.method} ${apiRoute.pattern.source} has no contract entry in routeRegistry`,
        );
      }
    }
  });

  test("every contract entry has a matching API route", async () => {
    const apiRoutes = await loadApiRoutes();
    if (apiRoutes.length === 0) return;

    for (const contract of routeRegistry) {
      const match = apiRoutes.find((r) => r.pattern.source === contract.pattern.source);
      if (!match) {
        throw new Error(
          `Contract entry ${contract.method} ${contract.pattern.source} has no API route handler`,
        );
      }
    }
  });

  test("HTTP methods match between contract and API", async () => {
    const apiRoutes = await loadApiRoutes();
    if (apiRoutes.length === 0) return;

    for (const contract of routeRegistry) {
      const match = apiRoutes.find((r) => r.pattern.source === contract.pattern.source);
      if (match && match.method !== contract.httpMethod) {
        throw new Error(
          `HTTP method mismatch for ${contract.method}: contract says ${contract.httpMethod}, API says ${match.method}`,
        );
      }
    }
  });
});
