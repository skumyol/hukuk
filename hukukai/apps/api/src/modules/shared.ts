import type { SpecId } from "@hukukai/contracts";

export type ApiModuleDescriptor = {
  name: string;
  specs: SpecId[];
  summary: string;
  status: "active" | "wip" | "scaffold" | "blocked_legal" | "deferred";
};

export function notImplemented(moduleName: string): never {
  throw new Error(`${moduleName} is scaffolded but not implemented yet`);
}
