// D20 / SPEC-007 §7 — Observability module barrel

export { type LogContext, Logger, type LogLevel, log, workerLog } from "./logger";
export { createRequestMeta, type RequestMeta, requestLogger, tracedRequest } from "./middleware";
export {
  context,
  getTracer,
  initObservability,
  type ObservabilityConfig,
  startSpan,
  withSpan,
  withSpanAsync,
} from "./otel";

export const observabilityModule = {
  name: "observability",
  specs: ["SPEC-007"],
  summary:
    "Structured JSON logging with PII scrubbing, OpenTelemetry traces/metrics via OTLP, Sentry error tracking with PII redaction.",
  status: "wip" as const,
};
