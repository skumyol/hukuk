#!/usr/bin/env bun
// SPEC-017 — AI Evaluation Harness CLI
// Run with: bun run eval:run
// Exits with code 1 if thresholds are not met (for CI integration)

import { checkThresholds, DEFAULT_THRESHOLDS, runEvalSuite } from "./eval-runner";

async function main() {
  console.info("=== AI Evaluation Harness (SPEC-017) ===");
  console.info("Running golden cases against RAG pipeline...\n");

  const report = await runEvalSuite();

  console.info("\n=== Results ===");
  console.info(`Total: ${report.summary.total}`);
  console.info(`Passed: ${report.summary.passed}`);
  console.info(`Failed: ${report.summary.failed}`);
  console.info(`Pass Rate: ${(report.summary.passRate * 100).toFixed(1)}%`);

  console.info("\n=== Metrics ===");
  console.info(`Retrieval Recall: ${report.metrics.avgRetrievalRecall.toFixed(2)}`);
  console.info(`Citation Correctness: ${report.metrics.avgCitationCorrectness.toFixed(2)}`);
  console.info(`Hallucination Rate: ${report.metrics.hallucinationRate.toFixed(2)}`);
  console.info(`Refusal Calibration: ${report.metrics.refusalCalibrationRate.toFixed(2)}`);
  console.info(`Number Accuracy: ${report.metrics.avgNumberAccuracy.toFixed(2)}`);

  console.info("\n=== Versions ===");
  console.info(`Provider: ${report.versions.provider}`);
  console.info(`Model: ${report.versions.model}`);
  console.info(`Embedding: ${report.versions.embedding}`);
  console.info(`Reranker: ${report.versions.reranker}`);

  // Show failed cases
  const failed = report.results.filter((r) => !r.passed);
  if (failed.length > 0) {
    console.info("\n=== Failed Cases ===");
    for (const f of failed) {
      console.info(`  [${f.caseId}] ${f.details ?? "no details"}`);
    }
  }

  // Threshold gate
  console.info("\n=== Threshold Gate ===");
  const gate = checkThresholds(report, DEFAULT_THRESHOLDS);
  if (gate.passed) {
    console.info("PASSED — all thresholds met");
    process.exit(0);
  } else {
    console.info("FAILED — threshold violations:");
    for (const f of gate.failures) {
      console.info(`  - ${f}`);
    }
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Eval harness crashed:", err);
  process.exit(2);
});
