// SPEC-013 §3.4 — Rule selection logic
// Selects the applicable rule version for a given trigger date. Never guesses.

import type { LegalDeadlineRule } from "@hukukai/domain";

export class NoMatchingRuleError extends Error {
  constructor(
    public jurisdiction: string,
    public ruleKey: string,
    public triggerEvent: string,
    public triggerDate: string,
  ) {
    super(
      `No matching rule found for jurisdiction=${jurisdiction}, ruleKey=${ruleKey}, triggerEvent=${triggerEvent}, triggerDate=${triggerDate}`,
    );
    this.name = "NoMatchingRuleError";
  }
}

export class AmbiguousRuleError extends Error {
  constructor(
    public jurisdiction: string,
    public ruleKey: string,
    public triggerEvent: string,
    public triggerDate: string,
    public count: number,
  ) {
    super(
      `Multiple (${count}) matching rules found for jurisdiction=${jurisdiction}, ruleKey=${ruleKey}, triggerEvent=${triggerEvent}, triggerDate=${triggerDate}. This should not happen — effective periods must not overlap.`,
    );
    this.name = "AmbiguousRuleError";
  }
}

export function selectRule(
  rules: LegalDeadlineRule[],
  jurisdiction: string,
  ruleKey: string,
  triggerEvent: string,
  triggerDate: string,
): LegalDeadlineRule {
  const candidates = rules.filter(
    (r) =>
      r.jurisdiction === jurisdiction &&
      r.ruleKey === ruleKey &&
      r.triggerEvent === triggerEvent &&
      r.effectiveFrom <= triggerDate &&
      (r.effectiveTo === null || r.effectiveTo === undefined || triggerDate <= r.effectiveTo),
  );

  if (candidates.length === 0) {
    throw new NoMatchingRuleError(jurisdiction, ruleKey, triggerEvent, triggerDate);
  }

  if (candidates.length > 1) {
    throw new AmbiguousRuleError(
      jurisdiction,
      ruleKey,
      triggerEvent,
      triggerDate,
      candidates.length,
    );
  }

  return candidates[0];
}
