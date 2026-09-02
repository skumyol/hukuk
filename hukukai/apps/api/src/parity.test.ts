import { describe, expect, test } from "bun:test";
import { routeRegistry } from "@hukukai/contracts";
import { handlerRegistry } from "./index";

// SPEC-002 §9.1 — Contract parity: every routeRegistry method must have a handler.
describe("route-handler parity", () => {
  test("every routeRegistry method has a handler in handlerRegistry", () => {
    const missing: string[] = [];
    for (const route of routeRegistry) {
      if (!handlerRegistry.has(route.method)) {
        missing.push(route.method);
      }
    }
    if (missing.length > 0) {
      console.error("Missing handlers for:", missing);
    }
    expect(missing).toEqual([]);
  });
});
