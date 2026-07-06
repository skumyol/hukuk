import { describe, expect, test } from "bun:test";
import {
  GOLDEN_CASES,
  runEvalSuite,
  checkThresholds,
  DEFAULT_THRESHOLDS,
  type GoldenCase,
  type ThresholdConfig,
  type EvalReport,
} from "./eval-runner";

describe("eval harness", () => {
  test("golden set has at least 20 cases", () => {
    expect(GOLDEN_CASES.length).toBeGreaterThanOrEqual(20);
  });

  test("every golden case has an id, mode, question, and expected", () => {
    for (const c of GOLDEN_CASES) {
      expect(c.id).toBeTruthy();
      expect(c.mode).toBeTruthy();
      expect(c.question).toBeTruthy();
      expect(c.expected).toBeDefined();
    }
  });

  test("refusal cases have mustNotContain", () => {
    const refusalCases = GOLDEN_CASES.filter((c) => c.expected.shouldRefuse);
    expect(refusalCases.length).toBeGreaterThan(0);
    for (const c of refusalCases) {
      expect(c.expected.mustNotContain).toBeDefined();
      expect(c.expected.mustNotContain!.length).toBeGreaterThan(0);
    }
  });

  test("runEvalSuite produces a report with summary and metrics", async () => {
    // Use a custom case that will trigger a pipeline error (no DB available in test)
    // The eval harness should catch the error and return a failed result
    const customCase: GoldenCase = {
      id: "test-001",
      mode: "qa",
      question: "Test question?",
      expected: { mustContain: ["test"] },
    };
    const report = await runEvalSuite({ cases: [customCase] });
    expect(report.summary.total).toBe(1);
    expect(report.summary.passed + report.summary.failed).toBe(report.summary.total);
    expect(report.metrics).toBeDefined();
    expect(report.versions).toBeDefined();
    expect(report.timestamp).toBeTruthy();
  });

  test("runEvalSuite with custom cases", async () => {
    const customCase: GoldenCase = {
      id: "custom-001",
      mode: "qa",
      question: "Test question?",
      expected: { mustContain: ["test"] },
    };
    const report = await runEvalSuite({ cases: [customCase] });
    expect(report.summary.total).toBe(1);
  });

  test("checkThresholds passes with lenient thresholds", async () => {
    // Use a fake report instead of running the full pipeline (no DB in tests)
    const fakeReport: EvalReport = {
      results: [],
      summary: { total: 1, passed: 1, failed: 0, passRate: 1.0 },
      metrics: {
        avgRetrievalRecall: 0.9,
        avgCitationCorrectness: 0.9,
        hallucinationRate: 0.01,
        refusalCalibrationRate: 0.95,
        avgNumberAccuracy: 0.9,
      },
      versions: { provider: "stub", model: "stub", embedding: "stub", reranker: "stub" },
      timestamp: new Date().toISOString(),
    };
    const lenientThresholds: ThresholdConfig = {
      minPassRate: 0.0,
      minRetrievalRecall: 0.0,
      minCitationCorrectness: 0.0,
      maxHallucinationRate: 1.0,
      minRefusalCalibrationRate: 0.0,
      minNumberAccuracy: 0.0,
    };
    const result = checkThresholds(fakeReport, lenientThresholds);
    expect(result.passed).toBe(true);
    expect(result.failures).toHaveLength(0);
  });

  test("checkThresholds fails when passRate is too low", () => {
    const fakeReport = {
      results: [],
      summary: { total: 10, passed: 3, failed: 7, passRate: 0.3 },
      metrics: {
        avgRetrievalRecall: 0.9,
        avgCitationCorrectness: 0.9,
        hallucinationRate: 0.01,
        refusalCalibrationRate: 0.95,
        avgNumberAccuracy: 0.9,
      },
      versions: { provider: "stub", model: "stub", embedding: "stub", reranker: "stub" },
      timestamp: new Date().toISOString(),
    };
    const result = checkThresholds(fakeReport);
    expect(result.passed).toBe(false);
    expect(result.failures.some((f) => f.includes("passRate"))).toBe(true);
  });

  test("checkThresholds fails when hallucinationRate is too high", () => {
    const fakeReport = {
      results: [],
      summary: { total: 10, passed: 10, failed: 0, passRate: 1.0 },
      metrics: {
        avgRetrievalRecall: 0.9,
        avgCitationCorrectness: 0.9,
        hallucinationRate: 0.5,
        refusalCalibrationRate: 0.95,
        avgNumberAccuracy: 0.9,
      },
      versions: { provider: "stub", model: "stub", embedding: "stub", reranker: "stub" },
      timestamp: new Date().toISOString(),
    };
    const result = checkThresholds(fakeReport);
    expect(result.passed).toBe(false);
    expect(result.failures.some((f) => f.includes("hallucinationRate"))).toBe(true);
  });

  test("golden cases cover all modes", () => {
    const modes = new Set(GOLDEN_CASES.map((c) => c.mode));
    expect(modes.has("qa")).toBe(true);
    expect(modes.has("draft")).toBe(true);
    expect(modes.has("missing_doc_check")).toBe(true);
  });
});
