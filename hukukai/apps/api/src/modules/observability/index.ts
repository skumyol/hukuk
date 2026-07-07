// D20 / SPEC-007 §7 — Observability module barrel

export { Logger, log, workerLog, type LogLevel, type LogContext } from "./logger";
export {
  initObservability,
  getTracer,
  startSpan,
  withSpan,
  withSpanAsync,
  context,
  type ObservabilityConfig,
} from "./otel";
export { createRequestMeta, requestLogger, tracedRequest, type RequestMeta } from "./middleware";

export const observabilityModule = {
  name: "observability",
  specs: ["SPEC-007"],
  summary:
    "Structured JSON logging with PII scrubbing, OpenTelemetry traces/metrics via OTLP, Sentry error tracking with PII redaction.",
  status: "wip" as const,
};
