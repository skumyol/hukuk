// D20 / SPEC-007 §7 — OpenTelemetry + Sentry initialization
// This module must be imported BEFORE any other module to ensure
// auto-instrumentation wraps correctly. In production, OTel exports via OTLP
// to a collector; in dev, spans go to console. Sentry is env-gated.

import {
  context,
  DiagConsoleLogger,
  DiagLogLevel,
  diag,
  type Span,
  type Tracer,
  trace,
} from "@opentelemetry/api";
import type { ErrorEvent as SentryErrorEvent } from "@sentry/bun";

let tracer: Tracer | null = null;
let initialized = false;

export type ObservabilityConfig = {
  serviceName: string;
  serviceVersion?: string;
  otelEndpoint?: string;
  sentryDsn?: string;
  environment?: string;
};

export function initObservability(config: ObservabilityConfig): void {
  if (initialized) return;
  initialized = true;

  const env = config.environment ?? process.env.NODE_ENV ?? "development";

  diag.setLogger(
    new DiagConsoleLogger(),
    env === "development" ? DiagLogLevel.INFO : DiagLogLevel.WARN,
  );

  // OTel SDK setup — lazy import to avoid loading in test env
  if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT || env === "development") {
    setupOtel(config, env).catch((err) => {
      diag.error("Failed to initialize OpenTelemetry", err);
    });
  }

  // Sentry — env-gated
  if (config.sentryDsn || process.env.SENTRY_DSN) {
    // biome-ignore lint/style/noNonNullAssertion: known non-null
    setupSentry(config.sentryDsn ?? process.env.SENTRY_DSN!, env, config.serviceName).catch(
      (err) => {
        diag.error("Failed to initialize Sentry", err);
      },
    );
  }

  tracer = trace.getTracer(config.serviceName, config.serviceVersion);
}

async function setupOtel(config: ObservabilityConfig, env: string): Promise<void> {
  const { NodeSDK } = await import("@opentelemetry/sdk-node");
  const { OTLPMetricExporter } = await import("@opentelemetry/exporter-metrics-otlp-http");
  const { OTLPTraceExporter } = await import("@opentelemetry/exporter-trace-otlp-http");
  const { PeriodicExportingMetricReader } = await import("@opentelemetry/sdk-metrics");
  const { BatchSpanProcessor } = await import("@opentelemetry/sdk-trace-base");
  const { resourceFromAttributes } = await import("@opentelemetry/resources");
  const { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION, ATTR_SERVICE_NAMESPACE } = await import(
    "@opentelemetry/semantic-conventions"
  );

  const otelEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ?? "http://localhost:4318";

  const traceExporter = new OTLPTraceExporter({ url: `${otelEndpoint}/v1/traces` });
  const metricExporter = new OTLPMetricExporter({ url: `${otelEndpoint}/v1/metrics` });

  const sdk = new NodeSDK({
    resource: resourceFromAttributes({
      [ATTR_SERVICE_NAME]: config.serviceName,
      [ATTR_SERVICE_VERSION]: config.serviceVersion ?? "0.3.0",
      [ATTR_SERVICE_NAMESPACE]: "hukukai",
      "deployment.environment": env,
    }),
    spanProcessor: new BatchSpanProcessor(traceExporter),
    metricReader: new PeriodicExportingMetricReader({
      exporter: metricExporter,
      exportIntervalMillis: 30_000,
    }),
  });

  sdk.start();

  // Graceful shutdown
  const shutdown = async () => {
    await sdk.shutdown();
  };
  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

async function setupSentry(dsn: string, env: string, serviceName: string): Promise<void> {
  const Sentry = await import("@sentry/bun");

  Sentry.init({
    dsn,
    environment: env,
    serverName: serviceName,
    tracesSampleRate: env === "production" ? 0.1 : 1.0,
    // PII scrubbing — Sentry should never receive raw PII
    beforeSend(event: SentryErrorEvent) {
      if (event.request) {
        delete event.request.headers;
        delete event.request.cookies;
        delete event.request.data;
      }
      if (event.extra) {
        for (const key of Object.keys(event.extra)) {
          if (/token|password|secret|key|auth/i.test(key)) {
            delete event.extra[key];
          }
        }
      }
      return event;
    },
    ignoreErrors: [
      // Network errors that are not actionable
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "UND_ERR_SOCKET",
    ],
  });
}

export function getTracer(): Tracer {
  if (!tracer) {
    tracer = trace.getTracer("hukukai");
  }
  return tracer;
}

export function startSpan(name: string, attributes?: Record<string, string>): Span | null {
  const t = getTracer();
  const span = t.startSpan(name, { attributes });
  return span;
}

export function withSpan<T>(
  name: string,
  fn: (span: Span) => T,
  attributes?: Record<string, string>,
): T {
  const t = getTracer();
  return t.startActiveSpan(name, { attributes }, (span) => {
    try {
      const result = fn(span);
      if (result instanceof Promise) {
        return result.catch((err) => {
          span.recordException(err);
          span.setStatus({ code: 2, message: err.message });
          span.end();
          throw err;
        }) as T;
      }
      span.end();
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: 2, message: (err as Error).message });
      span.end();
      throw err;
    }
  });
}

export async function withSpanAsync<T>(
  name: string,
  fn: (span: Span) => Promise<T>,
  attributes?: Record<string, string>,
): Promise<T> {
  const t = getTracer();
  return t.startActiveSpan(name, { attributes }, async (span) => {
    try {
      const result = await fn(span);
      span.end();
      return result;
    } catch (err) {
      span.recordException(err as Error);
      span.setStatus({ code: 2, message: (err as Error).message });
      span.end();
      throw err;
    }
  });
}

export { context };
