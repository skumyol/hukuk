import type {
  UyapActionResult,
  UyapAdapterAction,
  UyapPageSnapshot,
  UyapPageType,
} from "@hukukai/contracts";
import { buildSnapshot, detectPageType } from "../snapshot";

export type UyapAdapter = {
  canHandlePage(): boolean;
  getPageType(): UyapPageType;
  extractSnapshot(): UyapPageSnapshot;
  performAction?(action: UyapAdapterAction): Promise<UyapActionResult>;
};

export function createSessionDetector(): UyapAdapter {
  return {
    canHandlePage: () => true,
    getPageType: () => detectPageType(location.href),
    extractSnapshot: () =>
      buildSnapshot({
        pageType: detectPageType(location.href),
        textBlocks: [],
        tables: [],
      }),
  };
}
